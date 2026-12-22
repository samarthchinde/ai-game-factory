import crypto from 'node:crypto';
import type { SqliteDb } from '../db/connection.js';

export type UserRole = 'admin' | 'user';

export interface UserRecord {
  id: string;
  username: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface PublicUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
  projectCount?: number;
  loginCount?: number;
}

export interface LoginActivityRecord {
  id: string;
  userId: string | null;
  identifier: string;
  eventType: 'login_success' | 'login_failed';
  ipAddress: string | null;
  userAgent: string | null;
  failureReason: string | null;
  createdAt: string;
}

export interface ListUsersFilter {
  search?: string;
  role?: UserRole;
  status?: 'active' | 'inactive';
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenHash: string;
  csrfToken: string;
  ipAddress: string | null;
  userAgent: string | null;
  expiresAt: string;
  createdAt: string;
  lastSeenAt: string;
}

interface UserRow {
  id: string;
  username: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: string;
  is_active: number;
  must_change_password: number;
  created_at: string;
  updated_at: string;
  last_login_at: string | null;
  project_count?: number;
  login_count?: number;
}

function mapUserRow(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    role: row.role === 'admin' ? 'admin' : 'user',
    isActive: row.is_active === 1,
    mustChangePassword: row.must_change_password === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastLoginAt: row.last_login_at,
  };
}

export function toPublicUser(
  user: UserRecord,
  projectCount?: number,
  loginCount?: number,
): PublicUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    lastLoginAt: user.lastLoginAt,
    ...(projectCount !== undefined ? { projectCount } : {}),
    ...(loginCount !== undefined ? { loginCount } : {}),
  };
}

export class SqliteAuthRepository {
  constructor(private readonly db: SqliteDb) {}

  countUsers(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    return row.cnt;
  }

  countActiveAdmins(): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = 1`)
      .get() as { cnt: number };
    return row.cnt;
  }

  countUnownedProjects(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM projects WHERE owner_id IS NULL')
      .get() as { cnt: number };
    return row.cnt;
  }

  findById(id: string): UserRecord | null {
    const row = this.db
      .prepare(
        `SELECT id, username, email, display_name, password_hash, role, is_active,
                must_change_password, created_at, updated_at, last_login_at
         FROM users WHERE id = ?`,
      )
      .get(id) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  findByIdentifier(identifier: string): UserRecord | null {
    const normalized = identifier.trim();
    const row = this.db
      .prepare(
        `SELECT id, username, email, display_name, password_hash, role, is_active,
                must_change_password, created_at, updated_at, last_login_at
         FROM users WHERE username = ? OR email = ?`,
      )
      .get(normalized, normalized) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  getPrimaryAdminId(): string | null {
    const row = this.db
      .prepare(`SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1`)
      .get() as { id: string } | undefined;
    return row?.id ?? null;
  }

  listUsers(filter: ListUsersFilter = {}): PublicUser[] {
    const clauses: string[] = [];
    const params: unknown[] = [];

    const q = filter.search?.trim();
    if (q) {
      clauses.push('(u.username LIKE ? OR u.email LIKE ? OR u.display_name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (filter.role === 'admin' || filter.role === 'user') {
      clauses.push('u.role = ?');
      params.push(filter.role);
    }
    if (filter.status === 'active') {
      clauses.push('u.is_active = 1');
    } else if (filter.status === 'inactive') {
      clauses.push('u.is_active = 0');
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(
        `SELECT u.id, u.username, u.email, u.display_name, u.password_hash, u.role,
                u.is_active, u.must_change_password, u.created_at, u.updated_at, u.last_login_at,
                (SELECT COUNT(*) FROM projects p WHERE p.owner_id = u.id) AS project_count,
                (SELECT COUNT(*) FROM login_activity la WHERE la.user_id = u.id AND la.event_type = 'login_success') AS login_count
         FROM users u
         ${where}
         ORDER BY u.created_at ASC`,
      )
      .all(...params) as UserRow[];

    return rows.map((r) => toPublicUser(mapUserRow(r), r.project_count ?? 0, r.login_count ?? 0));
  }

  recordLoginActivity(input: {
    userId?: string | null;
    identifier: string;
    eventType: 'login_success' | 'login_failed';
    ipAddress?: string | null;
    userAgent?: string | null;
    failureReason?: string | null;
  }): LoginActivityRecord {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO login_activity (
           id, user_id, identifier, event_type, ip_address, user_agent, failure_reason, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.userId ?? null,
        input.identifier.slice(0, 120),
        input.eventType,
        input.ipAddress ?? null,
        input.userAgent ? input.userAgent.slice(0, 240) : null,
        input.failureReason ?? null,
        createdAt,
      );
    return {
      id,
      userId: input.userId ?? null,
      identifier: input.identifier.slice(0, 120),
      eventType: input.eventType,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 240) : null,
      failureReason: input.failureReason ?? null,
      createdAt,
    };
  }

  listLoginActivityForUser(userId: string, limit = 50): LoginActivityRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, user_id, identifier, event_type, ip_address, user_agent, failure_reason, created_at
         FROM login_activity
         WHERE user_id = ?
         ORDER BY created_at DESC
         LIMIT ?`,
      )
      .all(userId, Math.max(1, Math.min(200, limit))) as Array<{
      id: string;
      user_id: string | null;
      identifier: string;
      event_type: 'login_success' | 'login_failed';
      ip_address: string | null;
      user_agent: string | null;
      failure_reason: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      identifier: r.identifier,
      eventType: r.event_type,
      ipAddress: r.ip_address,
      userAgent: r.user_agent,
      failureReason: r.failure_reason,
      createdAt: r.created_at,
    }));
  }

  createUser(input: {
    id?: string;
    username: string;
    email: string;
    displayName: string;
    passwordHash: string;
    role: UserRole;
    isActive?: boolean;
    mustChangePassword?: boolean;
  }): UserRecord {
    const id = input.id ?? crypto.randomUUID();
    const now = new Date().toISOString();
    const isActive = input.isActive !== false;
    const mustChangePassword = input.mustChangePassword === true;

    this.db
      .prepare(
        `INSERT INTO users (
           id, username, email, display_name, password_hash, role,
           is_active, must_change_password, created_at, updated_at, last_login_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
      )
      .run(
        id,
        input.username.trim(),
        input.email.trim().toLowerCase(),
        input.displayName.trim(),
        input.passwordHash,
        input.role,
        isActive ? 1 : 0,
        mustChangePassword ? 1 : 0,
        now,
        now,
      );

    return {
      id,
      username: input.username.trim(),
      email: input.email.trim().toLowerCase(),
      displayName: input.displayName.trim(),
      passwordHash: input.passwordHash,
      role: input.role,
      isActive,
      mustChangePassword,
      createdAt: now,
      updatedAt: now,
      lastLoginAt: null,
    };
  }

  updateUser(
    id: string,
    patch: {
      username?: string;
      email?: string;
      displayName?: string;
      role?: UserRole;
      isActive?: boolean;
      mustChangePassword?: boolean;
    },
  ): UserRecord | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const now = new Date().toISOString();
    const next = {
      username: patch.username !== undefined ? patch.username.trim() : existing.username,
      email: patch.email !== undefined ? patch.email.trim().toLowerCase() : existing.email,
      displayName: patch.displayName !== undefined ? patch.displayName.trim() : existing.displayName,
      role: patch.role ?? existing.role,
      isActive: patch.isActive ?? existing.isActive,
      mustChangePassword: patch.mustChangePassword ?? existing.mustChangePassword,
    };

    this.db
      .prepare(
        `UPDATE users
         SET username = ?, email = ?, display_name = ?, role = ?,
             is_active = ?, must_change_password = ?, updated_at = ?
         WHERE id = ?`,
      )
      .run(
        next.username,
        next.email,
        next.displayName,
        next.role,
        next.isActive ? 1 : 0,
        next.mustChangePassword ? 1 : 0,
        now,
        id,
      );

    return {
      ...existing,
      ...next,
      updatedAt: now,
    };
  }

  updatePasswordHash(id: string, passwordHash: string, mustChangePassword = false): void {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE users SET password_hash = ?, must_change_password = ?, updated_at = ? WHERE id = ?`,
      )
      .run(passwordHash, mustChangePassword ? 1 : 0, now, id);
  }

  recordLastLogin(id: string): string {
    const now = new Date().toISOString();
    this.db.prepare('UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
    return now;
  }

  deleteUser(id: string, reassignProjectsToUserId?: string): boolean {
    const run = this.db.transaction(() => {
      if (reassignProjectsToUserId) {
        this.db
          .prepare('UPDATE projects SET owner_id = ? WHERE owner_id = ?')
          .run(reassignProjectsToUserId, id);
        this.db
          .prepare('UPDATE jobs SET owner_id = ? WHERE owner_id = ?')
          .run(reassignProjectsToUserId, id);
        this.db
          .prepare('UPDATE assets SET owner_id = ? WHERE owner_id = ?')
          .run(reassignProjectsToUserId, id);
      } else {
        this.db.prepare('DELETE FROM projects WHERE owner_id = ?').run(id);
      }
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
      const res = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
      return res.changes > 0;
    });
    return run();
  }

  assignUnownedDataToUser(userId: string): { projects: number; jobs: number; assets: number } {
    const run = this.db.transaction(() => {
      const pRes = this.db
        .prepare('UPDATE projects SET owner_id = ? WHERE owner_id IS NULL')
        .run(userId);
      const jRes = this.db
        .prepare('UPDATE jobs SET owner_id = ? WHERE owner_id IS NULL')
        .run(userId);
      const aRes = this.db
        .prepare('UPDATE assets SET owner_id = ? WHERE owner_id IS NULL')
        .run(userId);
      return {
        projects: pRes.changes,
        jobs: jRes.changes,
        assets: aRes.changes,
      };
    });
    return run();
  }

  createSession(input: {
    userId: string;
    tokenHash: string;
    csrfToken: string;
    expiresAt: string;
    ipAddress?: string | null;
    userAgent?: string | null;
  }): SessionRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO sessions (id, user_id, token_hash, csrf_token, ip_address, user_agent, expires_at, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.userId,
        input.tokenHash,
        input.csrfToken,
        input.ipAddress ?? null,
        input.userAgent ?? null,
        input.expiresAt,
        now,
        now,
      );

    return {
      id,
      userId: input.userId,
      tokenHash: input.tokenHash,
      csrfToken: input.csrfToken,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
      expiresAt: input.expiresAt,
      createdAt: now,
      lastSeenAt: now,
    };
  }

  findSessionWithUserByTokenHash(
    tokenHash: string,
  ): { session: SessionRecord; user: UserRecord } | null {
    const row = this.db
      .prepare(
        `SELECT
           s.id AS s_id, s.user_id AS s_user_id, s.token_hash AS s_token_hash,
           s.csrf_token AS s_csrf_token, s.ip_address AS s_ip_address,
           s.user_agent AS s_user_agent, s.expires_at AS s_expires_at,
           s.created_at AS s_created_at, s.last_seen_at AS s_last_seen_at,
           u.id, u.username, u.email, u.display_name, u.password_hash, u.role,
           u.is_active, u.must_change_password, u.created_at, u.updated_at, u.last_login_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ?`,
      )
      .get(tokenHash) as
      | (UserRow & {
          s_id: string;
          s_user_id: string;
          s_token_hash: string;
          s_csrf_token: string;
          s_ip_address: string | null;
          s_user_agent: string | null;
          s_expires_at: string;
          s_created_at: string;
          s_last_seen_at: string;
        })
      | undefined;

    if (!row) return null;
    return {
      session: {
        id: row.s_id,
        userId: row.s_user_id,
        tokenHash: row.s_token_hash,
        csrfToken: row.s_csrf_token,
        ipAddress: row.s_ip_address,
        userAgent: row.s_user_agent,
        expiresAt: row.s_expires_at,
        createdAt: row.s_created_at,
        lastSeenAt: row.s_last_seen_at,
      },
      user: mapUserRow(row),
    };
  }

  touchSession(sessionId: string): void {
    this.db
      .prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?')
      .run(new Date().toISOString(), sessionId);
  }

  deleteSessionById(sessionId: string): void {
    this.db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
  }

  deleteSessionsForUser(userId: string, exceptSessionId?: string): void {
    if (exceptSessionId) {
      this.db
        .prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?')
        .run(userId, exceptSessionId);
    } else {
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    }
  }

  deleteExpiredSessions(): number {
    const res = this.db
      .prepare('DELETE FROM sessions WHERE expires_at <= ?')
      .run(new Date().toISOString());
    return res.changes;
  }

  getLoginAttempt(key: string): { attempts: number; firstAttemptAt: string; lockedUntil: string | null } | null {
    const row = this.db
      .prepare('SELECT attempts, first_attempt_at, locked_until FROM login_attempts WHERE key = ?')
      .get(key) as { attempts: number; first_attempt_at: string; locked_until: string | null } | undefined;
    if (!row) return null;
    return {
      attempts: row.attempts,
      firstAttemptAt: row.first_attempt_at,
      lockedUntil: row.locked_until,
    };
  }

  upsertLoginAttempt(key: string, attempts: number, firstAttemptAt: string, lockedUntil: string | null): void {
    this.db
      .prepare(
        `INSERT INTO login_attempts (key, attempts, first_attempt_at, locked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           attempts = excluded.attempts,
           first_attempt_at = excluded.first_attempt_at,
           locked_until = excluded.locked_until`,
      )
      .run(key, attempts, firstAttemptAt, lockedUntil);
  }

  clearLoginAttempt(key: string): void {
    this.db.prepare('DELETE FROM login_attempts WHERE key = ?').run(key);
  }
}

