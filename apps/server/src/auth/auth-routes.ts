import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import { AppError } from '../errors.js';
import { toPublicUser } from './auth-repository.js';
import { type AuthService } from './auth-service.js';
import {
  clearAuthCookies,
  requireAdminUser,
  requireAuthUser,
  setAuthCookies,
} from './middleware.js';

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(40, 'Username must be at most 40 characters')
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., and -');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const setupSchema = z.object({
  username: usernameSchema,
  email: z.string().trim().email('Valid email address is required').max(120),
  displayName: z.string().trim().min(1).max(80).optional(),
  password: passwordSchema,
});

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required').max(120),
  password: z.string().min(1, 'Password is required').max(128),
});

const registerSchema = z
  .object({
    displayName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(80),
    username: usernameSchema,
    email: z.string().trim().email('Valid email address is required').max(120),
    password: passwordSchema,
  })
  .strict();

const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    email: z.string().trim().email().max(120).optional(),
  })
  .refine((v) => v.displayName !== undefined || v.email !== undefined, {
    message: 'Provide at least displayName or email to update',
  });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: passwordSchema,
});

const createUserSchema = z.object({
  username: usernameSchema,
  email: z.string().trim().email('Valid email address is required').max(120),
  displayName: z.string().trim().min(1, 'Display name is required').max(80),
  password: passwordSchema,
  role: z.enum(['admin', 'user']).default('user'),
  isActive: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
});

const updateUserSchema = z
  .object({
    username: usernameSchema.optional(),
    email: z.string().trim().email().max(120).optional(),
    displayName: z.string().trim().min(1).max(80).optional(),
    role: z.enum(['admin', 'user']).optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, {
    message: 'Provide at least one field to update',
  });

const resetPasswordSchema = z.object({
  newPassword: passwordSchema,
  mustChangePassword: z.boolean().optional(),
});

export function registerAuthRoutes(
  app: FastifyInstance,
  auth: AuthService,
  config: AppConfig,
): void {
  app.get('/api/auth/status', async (req) => {
    const status = auth.getStatus();
    if (!req.authContext) {
      return {
        authenticated: false,
        needsSetup: status.needsSetup,
        hasExistingProjects: status.hasExistingProjects,
        user: null,
      };
    }
    return {
      authenticated: true,
      needsSetup: false,
      hasExistingProjects: status.hasExistingProjects,
      user: toPublicUser(req.authContext.user),
      csrfToken: req.authContext.session.csrfToken,
    };
  });

  app.post('/api/auth/setup', async (req, reply) => {
    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid setup input', parsed.error.issues);
    }
    const result = await auth.setupInitialAdmin({
      ...parsed.data,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] ?? null,
    });
    setAuthCookies(reply, config, req, result.token, result.session.csrfToken);
    return reply.status(201).send({
      user: result.user,
      csrfToken: result.session.csrfToken,
      migratedProjects: result.migratedProjects,
    });
  });

  app.post('/api/auth/register', async (req, reply) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Invalid registration input',
        parsed.error.issues,
      );
    }
    const user = await auth.registerUser(parsed.data);
    return reply.status(201).send({
      user,
      message: 'Account created successfully. You can now sign in.',
    });
  });

  app.post('/api/auth/login', async (req, reply) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid login input', parsed.error.issues);
    }
    const result = await auth.login({
      identifier: parsed.data.identifier,
      password: parsed.data.password,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] ?? null,
    });
    setAuthCookies(reply, config, req, result.token, result.session.csrfToken);
    return reply.send({
      user: result.user,
      csrfToken: result.session.csrfToken,
    });
  });

  app.post('/api/auth/logout', async (req, reply) => {
    if (req.authContext) {
      auth.logout(req.authContext.session.id);
    }
    clearAuthCookies(reply, config, req);
    return reply.send({ ok: true });
  });

  app.get('/api/auth/me', async (req) => {
    const ctx = requireAuthUser(req);
    return {
      user: toPublicUser(ctx.user),
      csrfToken: ctx.session.csrfToken,
    };
  });

  app.patch('/api/auth/profile', async (req) => {
    const ctx = requireAuthUser(req);
    const parsed = updateProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid profile update', parsed.error.issues);
    }
    const user = auth.updateOwnProfile(ctx.user.id, parsed.data);
    return { user };
  });

  app.post('/api/auth/change-password', async (req) => {
    const ctx = requireAuthUser(req);
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid password input', parsed.error.issues);
    }
    await auth.changeOwnPassword(
      ctx.user.id,
      ctx.session.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    return { ok: true };
  });

  // ── Admin User Management ───────────────────────────────────────────────────

  app.get('/api/admin/users', async (req) => {
    requireAdminUser(req);
    const query = req.query as { q?: string; role?: string; status?: string };
    const role = query.role === 'admin' || query.role === 'user' ? query.role : undefined;
    const status = query.status === 'active' || query.status === 'inactive' ? query.status : undefined;
    const users = auth.listUsers({ search: query.q, role, status });
    return { users };
  });

  app.get('/api/admin/users/:id/activity', async (req) => {
    requireAdminUser(req);
    const { id } = req.params as { id: string };
    return auth.getUserDetails(id);
  });

  app.post('/api/admin/users', async (req, reply) => {
    requireAdminUser(req);
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid user input', parsed.error.issues);
    }
    const user = await auth.adminCreateUser(parsed.data);
    return reply.status(201).send({ user });
  });

  app.patch('/api/admin/users/:id', async (req) => {
    const ctx = requireAdminUser(req);
    const { id } = req.params as { id: string };
    const parsed = updateUserSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid user update', parsed.error.issues);
    }
    const user = auth.adminUpdateUser(ctx.user.id, id, parsed.data);
    return { user };
  });

  app.post('/api/admin/users/:id/reset-password', async (req) => {
    requireAdminUser(req);
    const { id } = req.params as { id: string };
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid password input', parsed.error.issues);
    }
    await auth.adminResetPassword(id, parsed.data.newPassword, parsed.data.mustChangePassword ?? false);
    return { ok: true };
  });

  app.delete('/api/admin/users/:id', async (req) => {
    const ctx = requireAdminUser(req);
    const { id } = req.params as { id: string };
    const query = req.query as { reassign?: string };
    auth.adminDeleteUser(ctx.user.id, id, query.reassign === 'true');
    return { ok: true };
  });
}

