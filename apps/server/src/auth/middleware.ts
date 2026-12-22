import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { AppConfig } from '../config.js';
import { AppError } from '../errors.js';
import type { Project, ProjectRepository } from '../repositories/types.js';
import type { UserRecord } from './auth-repository.js';
import {
  type AuthContext,
  type AuthService,
  CSRF_COOKIE_NAME,
  SESSION_COOKIE_NAME,
} from './auth-service.js';
import { parseCookies, serializeCookie } from './cookies.js';

declare module 'fastify' {
  interface FastifyRequest {
    authContext: AuthContext | null;
    authViaBearer: boolean;
  }
}

const PUBLIC_API_ROUTES = new Set([
  'GET /api/health',
  'GET /api/auth/status',
  'POST /api/auth/setup',
  'POST /api/auth/register',
  'POST /api/auth/login',
  'POST /api/auth/logout',
  'POST /api/events',
]);

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function shouldUseSecureCookie(config: AppConfig, req: FastifyRequest): boolean {
  if (config.auth.cookieSecure === 'true') return true;
  if (config.auth.cookieSecure === 'false') return false;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return req.protocol === 'https';
}

export function setAuthCookies(
  reply: FastifyReply,
  config: AppConfig,
  req: FastifyRequest,
  token: string,
  csrfToken: string,
): void {
  const secure = shouldUseSecureCookie(config, req);
  const maxAgeSeconds = config.auth.sessionTtlHours * 3600;
  reply.header('Set-Cookie', [
    serializeCookie(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'Lax',
      secure,
      path: '/',
      maxAgeSeconds,
    }),
    serializeCookie(CSRF_COOKIE_NAME, csrfToken, {
      httpOnly: false,
      sameSite: 'Lax',
      secure,
      path: '/',
      maxAgeSeconds,
    }),
  ]);
}

export function clearAuthCookies(
  reply: FastifyReply,
  config: AppConfig,
  req: FastifyRequest,
): void {
  const secure = shouldUseSecureCookie(config, req);
  reply.header('Set-Cookie', [
    serializeCookie(SESSION_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'Lax',
      secure,
      path: '/',
      maxAgeSeconds: 0,
    }),
    serializeCookie(CSRF_COOKIE_NAME, '', {
      httpOnly: false,
      sameSite: 'Lax',
      secure,
      path: '/',
      maxAgeSeconds: 0,
    }),
  ]);
}

export function registerAuthMiddleware(app: FastifyInstance, auth: AuthService): void {
  app.decorateRequest('authContext', null);
  app.decorateRequest('authViaBearer', false);

  app.addHook('onRequest', async (req) => {
    const authHeader = req.headers.authorization;
    let rawToken: string | undefined;
    let viaBearer = false;

    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      rawToken = authHeader.slice(7).trim();
      viaBearer = true;
    } else {
      const cookies = parseCookies(req.headers.cookie);
      rawToken = cookies[SESSION_COOKIE_NAME];
    }

    req.authViaBearer = viaBearer;
    req.authContext = auth.authenticateToken(rawToken);

    const routePath = req.url.split('?')[0] ?? req.url;
    if (!routePath.startsWith('/api/')) {
      return;
    }

    const routeKey = `${req.method.toUpperCase()} ${routePath}`;
    if (PUBLIC_API_ROUTES.has(routeKey)) {
      return;
    }

    if (!req.authContext) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required. Please log in.');
    }

    if (!viaBearer && MUTATING_METHODS.has(req.method.toUpperCase())) {
      const csrfHeader = req.headers['x-csrf-token'];
      if (
        typeof csrfHeader !== 'string' ||
        csrfHeader.length === 0 ||
        csrfHeader !== req.authContext.session.csrfToken
      ) {
        throw new AppError(403, 'CSRF_INVALID', 'Invalid or missing CSRF token.');
      }
    }
  });
}

export function requireAuthUser(req: FastifyRequest): AuthContext {
  if (!req.authContext) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required.');
  }
  return req.authContext;
}

export function requireAdminUser(req: FastifyRequest): AuthContext {
  const ctx = requireAuthUser(req);
  if (ctx.user.role !== 'admin') {
    throw new AppError(403, 'FORBIDDEN', 'Administrator privileges are required.');
  }
  return ctx;
}

export function assertProjectOwnership(
  projects: ProjectRepository,
  projectId: string,
  user: UserRecord,
): Project {
  const project = projects.getById(projectId);
  if (!project) {
    throw new AppError(404, 'PROJECT_NOT_FOUND', `Project "${projectId}" not found`);
  }
  if (project.ownerId !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'You do not have permission to access this project.');
  }
  return project;
}

