import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AppConfig } from '../config.js';
import { AppError } from '../errors.js';
import {
  type ListUsersFilter,
  type LoginActivityRecord,
  type PublicUser,
  type SessionRecord,
  SqliteAuthRepository,
  toPublicUser,
  type UserRecord,
  type UserRole,
} from './auth-repository.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_COOKIE_NAME = 'gf_session';
export const CSRF_COOKIE_NAME = 'gf_csrf';

const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOCKOUT_MS = 15 * 60 * 1000;

export interface AuthContext {
  user: UserRecord;
  session: SessionRecord;
}

export class AuthService {
  private readonly sessionSecret: string;

  constructor(
    private readonly repo: SqliteAuthRepository,
    private readonly config: AppConfig,
  ) {
    this.sessionSecret = this.resolveSessionSecret(config);
  }

  private resolveSessionSecret(config: AppConfig): string {
    if (config.auth.sessionSecret) {
      return config.auth.sessionSecret;
    }
    if (config.nodeEnv === 'test') {
      return crypto.randomBytes(32).toString('hex');
    }
    const secretFile = path.join(config.dataDir, '.session-secret');
    try {
      if (fs.existsSync(secretFile)) {
        const existing = fs.readFileSync(secretFile, 'utf8').trim();
        if (existing.length >= 32) return existing;
      }
      fs.mkdirSync(config.dataDir, { recursive: true });
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFile, generated, { encoding: 'utf8', mode: 0o600 });
      return generated;
    } catch {
      return crypto.randomBytes(32).toString('hex');
    }
  }

  hashToken(rawToken: string): string {
    return crypto.createHmac('sha256', this.sessionSecret).update(rawToken).digest('hex');
  }

  getStatus(): { needsSetup: boolean; hasExistingProjects: boolean } {
    const userCount = this.repo.countUsers();
    const unowned = this.repo.countUnownedProjects();
    return {
      needsSetup: userCount === 0,
      hasExistingProjects: unowned > 0,
    };
  }

  async bootstrapAdminFromEnvIfConfigured(): Promise<UserRecord | null> {
    if (this.repo.countUsers() > 0) {
      return null;
    }
    const password = this.config.auth.adminPassword;
    if (!password) {
      return null;
    }
    const username = this.config.auth.adminUsername ?? 'admin';
    const email = this.config.auth.adminEmail ?? 'admin@local.parivestra';
    const passwordHash = await hashPassword(password);
    const admin = this.repo.createUser({
      username,
      email,
      displayName: 'Administrator',
      passwordHash,
      role: 'admin',
      isActive: true,
    });
    this.repo.assignUnownedDataToUser(admin.id);
    return admin;
  }

  async setupInitialAdmin(input: {
    username: string;
    email: string;
    displayName?: string;
    password: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<{ user: PublicUser; token: string; session: SessionRecord; migratedProjects: number }> {
    if (this.repo.countUsers() > 0) {
      throw new AppError(403, 'SETUP_ALREADY_COMPLETED', 'Initial administrator has already been configured.');
    }

    const passwordHash = await hashPassword(input.password);
    const admin = this.repo.createUser({
      username: input.username,
      email: input.email,
      displayName: input.displayName?.trim() || input.username.trim(),
      passwordHash,
      role: 'admin',
      isActive: true,
    });
    const assigned = this.repo.assignUnownedDataToUser(admin.id);
    const { token, session } = this.createSessionForUser(admin.id, input.ipAddress, input.userAgent);
    const lastLoginAt = this.repo.recordLastLogin(admin.id);
    return {
      user: toPublicUser({ ...admin, lastLoginAt }),
      token,
      session,
      migratedProjects: assigned.projects,
    };
  }

  async registerUser(input: {
    displayName: string;
    username: string;
    email: string;
    password: string;
  }): Promise<PublicUser> {
    const existingByUsername = this.repo.findByIdentifier(input.username);
    if (existingByUsername) {
      throw new AppError(409, 'DUPLICATE_USERNAME', 'That username is already taken.');
    }
    const existingByEmail = this.repo.findByIdentifier(input.email);
    if (existingByEmail) {
      throw new AppError(409, 'DUPLICATE_EMAIL', 'That email address is already registered.');
    }
    const passwordHash = await hashPassword(input.password);
    try {
      const created = this.repo.createUser({
        username: input.username,
        email: input.email,
        displayName: input.displayName,
        passwordHash,
        role: 'user',
        isActive: true,
        mustChangePassword: false,
      });
      return toPublicUser(created, 0, 0);
    } catch {
      throw new AppError(409, 'DUPLICATE_USER', 'Username or email is already registered.');
    }
  }

  private assertNotLocked(key: string): void {
    const attempt = this.repo.getLoginAttempt(key);
    if (!attempt || !attempt.lockedUntil) return;
    const lockedUntilMs = Date.parse(attempt.lockedUntil);
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const retryAfterSec = Math.ceil((lockedUntilMs - Date.now()) / 1000);
      throw new AppError(
        429,
        'TOO_MANY_LOGIN_ATTEMPTS',
        `Too many failed login attempts. Try again in ${Math.max(1, Math.ceil(retryAfterSec / 60))} minute(s).`,
        { retryAfterSeconds: retryAfterSec },
      );
    }
  }

  private recordFailedAttempt(key: string): void {
    const now = Date.now();
    const existing = this.repo.getLoginAttempt(key);
    if (!existing) {
      this.repo.upsertLoginAttempt(key, 1, new Date(now).toISOString(), null);
      return;
    }
    const firstMs = Date.parse(existing.firstAttemptAt);
    if (!Number.isFinite(firstMs) || now - firstMs > ATTEMPT_WINDOW_MS) {
      this.repo.upsertLoginAttempt(key, 1, new Date(now).toISOString(), null);
      return;
    }
    const nextCount = existing.attempts + 1;
    const lockedUntil =
      nextCount >= MAX_FAILED_ATTEMPTS ? new Date(now + LOCKOUT_MS).toISOString() : null;
    this.repo.upsertLoginAttempt(key, nextCount, existing.firstAttemptAt, lockedUntil);
  }

  async login(input: {
    identifier: string;
    password: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): Promise<{ user: PublicUser; token: string; session: SessionRecord }> {
    const normalizedId = input.identifier.trim().toLowerCase();
    const acctKey = `acct:${normalizedId}`;
    const ipKey = `ip:${input.ipAddress || 'unknown'}`;

    const user = this.repo.findByIdentifier(input.identifier);

    try {
      this.assertNotLocked(acctKey);
      this.assertNotLocked(ipKey);
    } catch (err) {
      this.repo.recordLoginActivity({
        userId: user?.id ?? null,
        identifier: input.identifier.trim(),
        eventType: 'login_failed',
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        failureReason: 'rate_limited',
      });
      throw err;
    }

    if (!user) {
      this.recordFailedAttempt(acctKey);
      this.recordFailedAttempt(ipKey);
      this.repo.recordLoginActivity({
        userId: null,
        identifier: input.identifier.trim(),
        eventType: 'login_failed',
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        failureReason: 'unknown_user',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password.');
    }

    const ok = await verifyPassword(input.password, user.passwordHash);
    if (!ok) {
      this.recordFailedAttempt(acctKey);
      this.recordFailedAttempt(ipKey);
      this.repo.recordLoginActivity({
        userId: user.id,
        identifier: input.identifier.trim(),
        eventType: 'login_failed',
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        failureReason: 'invalid_password',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username/email or password.');
    }

    if (!user.isActive) {
      this.repo.recordLoginActivity({
        userId: user.id,
        identifier: input.identifier.trim(),
        eventType: 'login_failed',
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        failureReason: 'account_disabled',
      });
      throw new AppError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated. Contact an administrator.');
    }

    this.repo.clearLoginAttempt(acctKey);
    this.repo.clearLoginAttempt(ipKey);

    const lastLoginAt = this.repo.recordLastLogin(user.id);
    this.repo.recordLoginActivity({
      userId: user.id,
      identifier: user.username,
      eventType: 'login_success',
      ipAddress: input.ipAddress,
      userAgent: input.userAgent,
    });
    const { token, session } = this.createSessionForUser(user.id, input.ipAddress, input.userAgent);
    return {
      user: toPublicUser({ ...user, lastLoginAt }),
      token,
      session,
    };
  }

  createSessionForUser(
    userId: string,
    ipAddress?: string | null,
    userAgent?: string | null,
  ): { token: string; session: SessionRecord } {
    this.repo.deleteExpiredSessions();
    const rawToken = crypto.randomBytes(32).toString('base64url');
    const tokenHash = this.hashToken(rawToken);
    const csrfToken = crypto.randomBytes(24).toString('base64url');
    const expiresAt = new Date(
      Date.now() + this.config.auth.sessionTtlHours * 60 * 60 * 1000,
    ).toISOString();

    const session = this.repo.createSession({
      userId,
      tokenHash,
      csrfToken,
      expiresAt,
      ipAddress,
      userAgent,
    });
    return { token: rawToken, session };
  }

  authenticateToken(rawToken: string | undefined): AuthContext | null {
    if (!rawToken || rawToken.trim().length === 0) return null;
    const tokenHash = this.hashToken(rawToken.trim());
    const found = this.repo.findSessionWithUserByTokenHash(tokenHash);
    if (!found) return null;

    if (Date.parse(found.session.expiresAt) <= Date.now()) {
      this.repo.deleteSessionById(found.session.id);
      return null;
    }

    if (!found.user.isActive) {
      this.repo.deleteSessionById(found.session.id);
      return null;
    }

    this.repo.touchSession(found.session.id);
    return found;
  }

  logout(sessionId: string): void {
    this.repo.deleteSessionById(sessionId);
  }

  updateOwnProfile(
    userId: string,
    patch: { displayName?: string; email?: string },
  ): PublicUser {
    try {
      const updated = this.repo.updateUser(userId, patch);
      if (!updated) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
      }
      return toPublicUser(updated);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(409, 'DUPLICATE_USER', 'Email is already in use by another account.');
    }
  }

  async changeOwnPassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = this.repo.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    const ok = await verifyPassword(currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }
    const nextHash = await hashPassword(newPassword);
    this.repo.updatePasswordHash(userId, nextHash, false);
    this.repo.deleteSessionsForUser(userId, currentSessionId);
  }

  listUsers(filter: ListUsersFilter = {}): PublicUser[] {
    return this.repo.listUsers(filter);
  }

  getUserDetails(targetId: string): { user: PublicUser; activity: LoginActivityRecord[] } {
    const users = this.repo.listUsers();
    const found = users.find((u) => u.id === targetId);
    if (!found) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    const activity = this.repo.listLoginActivityForUser(targetId, 50);
    return { user: found, activity };
  }

  async adminCreateUser(input: {
    username: string;
    email: string;
    displayName: string;
    password: string;
    role: UserRole;
    isActive?: boolean;
    mustChangePassword?: boolean;
  }): Promise<PublicUser> {
    const existing =
      this.repo.findByIdentifier(input.username) ?? this.repo.findByIdentifier(input.email);
    if (existing) {
      throw new AppError(409, 'DUPLICATE_USER', 'Username or email is already registered.');
    }
    const passwordHash = await hashPassword(input.password);
    try {
      const created = this.repo.createUser({
        username: input.username,
        email: input.email,
        displayName: input.displayName,
        passwordHash,
        role: input.role,
        isActive: input.isActive,
        mustChangePassword: input.mustChangePassword,
      });
      return toPublicUser(created, 0);
    } catch {
      throw new AppError(409, 'DUPLICATE_USER', 'Username or email is already registered.');
    }
  }

  adminUpdateUser(
    actorId: string,
    targetId: string,
    patch: {
      username?: string;
      email?: string;
      displayName?: string;
      role?: UserRole;
      isActive?: boolean;
    },
  ): PublicUser {
    const target = this.repo.findById(targetId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    if (actorId === targetId && patch.isActive === false) {
      throw new AppError(400, 'CANNOT_DEACTIVATE_SELF', 'You cannot deactivate your own account.');
    }
    if (actorId === targetId && patch.role && patch.role !== 'admin') {
      throw new AppError(400, 'CANNOT_DEMOTE_SELF', 'You cannot remove your own admin role.');
    }

    const wouldRemoveActiveAdmin =
      target.role === 'admin' &&
      target.isActive &&
      ((patch.isActive !== undefined && !patch.isActive) ||
        (patch.role !== undefined && patch.role !== 'admin'));

    if (wouldRemoveActiveAdmin && this.repo.countActiveAdmins() <= 1) {
      throw new AppError(400, 'LAST_ADMIN_PROTECTED', 'At least one active administrator account is required.');
    }

    try {
      const updated = this.repo.updateUser(targetId, patch);
      if (!updated) {
        throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
      }
      if (!updated.isActive) {
        this.repo.deleteSessionsForUser(targetId);
      }
      return toPublicUser(updated);
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(409, 'DUPLICATE_USER', 'Username or email is already in use.');
    }
  }

  async adminResetPassword(
    targetId: string,
    newPassword: string,
    mustChangePassword = false,
  ): Promise<void> {
    const target = this.repo.findById(targetId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    const nextHash = await hashPassword(newPassword);
    this.repo.updatePasswordHash(targetId, nextHash, mustChangePassword);
    this.repo.deleteSessionsForUser(targetId);
  }

  adminDeleteUser(actorId: string, targetId: string, reassignToActor = false): void {
    if (actorId === targetId) {
      throw new AppError(400, 'CANNOT_DELETE_SELF', 'You cannot delete your own account.');
    }
    const target = this.repo.findById(targetId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    if (target.id === this.repo.getPrimaryAdminId()) {
      throw new AppError(400, 'PRIMARY_ADMIN_PROTECTED', 'The primary administrator account cannot be deleted.');
    }
    if (target.role === 'admin' && target.isActive && this.repo.countActiveAdmins() <= 1) {
      throw new AppError(400, 'LAST_ADMIN_PROTECTED', 'Cannot delete the last active administrator.');
    }
    this.repo.deleteUser(targetId, reassignToActor ? actorId : undefined);
  }
}

