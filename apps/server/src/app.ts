import fs from 'node:fs';
import path from 'node:path';
import {
  compile,
  CompilerBudgetError,
  CompilerValidationError,
} from '@ai-game-factory/compiler';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { z } from 'zod';
import { SqliteAuthRepository } from './auth/auth-repository.js';
import { registerAuthRoutes } from './auth/auth-routes.js';
import { AuthService } from './auth/auth-service.js';
import {
  assertProjectOwnership,
  registerAuthMiddleware,
  requireAuthUser,
} from './auth/middleware.js';
import type { AppConfig } from './config.js';
import { openDatabase, type SqliteDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { AppError, type ApiErrorBody } from './errors.js';
import { createRouterFromConfig, JobRunner } from './job-runner.js';
import { applyPersistedLlmOverlay } from './llm-settings.js';
import { SqliteBuildRepository } from './repositories/sqlite-build-repository.js';
import { SqlitePipelineRepository } from './repositories/sqlite-pipeline-repository.js';
import { SqliteProjectRepository } from './repositories/sqlite-project-repository.js';
import { SqliteVersionRepository } from './repositories/sqlite-version-repository.js';
import { registerFactoryRoutes } from './routes/factory-routes.js';

export const SERVER_VERSION = '0.1.0';

export interface BuildAppOptions {
  db?: SqliteDb;
  migrationsDir?: string;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

const GAME_CSP =
  "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'none'; object-src 'none'; base-uri 'none';";

const buildParamsSchema = z.object({
  id: z.string().min(1).regex(/^[a-zA-Z0-9_-]+$/),
  n: z.coerce.number().int().positive(),
});

export function buildApp(rawConfig: AppConfig, options: BuildAppOptions = {}): FastifyInstance {
  const initialLlmDefaults: AppConfig['llm'] = {
    ...rawConfig.llm,
    main: { ...rawConfig.llm.main },
    review: { ...rawConfig.llm.review },
  };
  const config = applyPersistedLlmOverlay(rawConfig);
  const ownsDb = !options.db;
  const db = options.db ?? openDatabase(path.join(config.dataDir, 'factory.db'));
  runMigrations(db, options.migrationsDir);

  const projects = new SqliteProjectRepository(db);
  const versions = new SqliteVersionRepository(db);
  const builds = new SqliteBuildRepository(db);
  const pipelineRepo = new SqlitePipelineRepository(db);
  const authRepo = new SqliteAuthRepository(db);
  const authService = new AuthService(authRepo, config);
  const router = createRouterFromConfig(config, pipelineRepo);
  const jobRunner = new JobRunner(config, projects, versions, builds, pipelineRepo, router);

  const app = Fastify({
    bodyLimit: 1024 * 1024,
    logger: {
      level: config.logLevel,
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'req.body.password',
        'req.body.currentPassword',
        'req.body.newPassword',
        'req.body.apiKey',
        'req.body.review.apiKey',
      ],
    },
  });

  const gamesOrigin = `http://localhost:${config.gamesPort}`;
  const webOrigins = config.webOrigin
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.register(cors, {
    origin: config.nodeEnv === 'test' ? true : [...webOrigins, gamesOrigin],
    credentials: true,
  });

  registerAuthMiddleware(app, authService);

  app.addHook('onReady', async () => {
    await authService.bootstrapAdminFromEnvIfConfigured();
  });

  app.setErrorHandler((err: FastifyError | AppError | Error, _req, reply) => {
    if (err instanceof AppError) {
      const body: ApiErrorBody = {
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
      };
      return reply.status(err.statusCode).send(body);
    }

    const fastifyErr = err as FastifyError;
    if (fastifyErr.validation) {
      const body: ApiErrorBody = {
        error: {
          code: 'VALIDATION_ERROR',
          message: fastifyErr.message,
          details: fastifyErr.validation,
        },
      };
      return reply.status(400).send(body);
    }

    app.log.error({ err }, 'Unhandled server error');
    const body: ApiErrorBody = {
      error: {
        code: 'INTERNAL_ERROR',
        message: config.nodeEnv === 'production' ? 'Internal server error' : err.message,
      },
    };
    return reply.status(fastifyErr.statusCode ?? 500).send(body);
  });

  app.get('/api/health', async (_req, reply) => {
    try {
      db.prepare('SELECT 1').get();
      return reply.send({
        status: 'ok',
        version: SERVER_VERSION,
        uptimeSeconds: Math.floor(process.uptime()),
        db: 'ok',
      });
    } catch (err) {
      app.log.error({ err }, 'Database health check failed');
      const body: ApiErrorBody = {
        error: {
          code: 'DB_UNAVAILABLE',
          message: 'Database health check failed',
        },
      };
      return reply.status(503).send(body);
    }
  });

  app.post('/api/projects/:id/versions/:n/build', async (req, reply) => {
    const parsed = buildParamsSchema.safeParse(req.params);
    if (!parsed.success) {
      throw new AppError(400, 'INVALID_PARAMS', 'Invalid project id or version number', parsed.error.issues);
    }
    const { id: projectId, n: versionNumber } = parsed.data;
    const { user } = requireAuthUser(req);
    assertProjectOwnership(projects, projectId, user);

    const version = versions.getByProjectAndNumber(projectId, versionNumber);
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${versionNumber} not found for project "${projectId}"`);
    }

    let specObj: unknown;
    try {
      specObj = JSON.parse(version.specJson);
    } catch {
      throw new AppError(400, 'INVALID_SPEC_JSON', 'Stored spec_json is not valid JSON');
    }

    const outDir = path.join(config.dataDir, 'builds', projectId, String(versionNumber));
    try {
      const compiled = await compile(specObj, {
        outDir,
        versionId: version.id,
        analyticsUrl: `${config.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
      });

      const build = builds.create({
        versionId: version.id,
        path: outDir,
        hash: compiled.hash,
        sizeBytes: compiled.sizeBytes,
        status: 'built',
      });

      const gamesBase = `http://localhost:${config.gamesPort}`;
      return reply.status(201).send({
        build,
        hash: compiled.hash,
        files: compiled.files,
        sizeBytes: compiled.sizeBytes,
        warnings: compiled.warnings,
        playUrl: `${gamesBase}/play/${projectId}/${versionNumber}/`,
      });
    } catch (err) {
      if (err instanceof CompilerValidationError) {
        throw new AppError(400, 'SPEC_VALIDATION_FAILED', err.message, err.issues);
      }
      if (err instanceof CompilerBudgetError) {
        throw new AppError(400, 'BUILD_SIZE_EXCEEDED', err.message);
      }
      throw err;
    }
  });

  registerAuthRoutes(app, authService, config);

  registerFactoryRoutes(app, {
    config,
    initialLlmDefaults,
    projects,
    versions,
    builds,
    pipelineRepo,
    jobRunner,
  });

  if (config.staticWebDir && fs.existsSync(config.staticWebDir)) {
    const staticDir = config.staticWebDir;
    app.register(fastifyStatic, {
      root: staticDir,
      prefix: '/',
      wildcard: false,
    });

    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) {
        const body: ApiErrorBody = {
          error: {
            code: 'NOT_FOUND',
            message: `Route ${req.method} ${req.url} not found`,
          },
        };
        return reply.status(404).send(body);
      }
      return reply.sendFile('index.html');
    });
  }

  app.decorate('db', db);
  app.decorate('projects', projects);
  app.decorate('versions', versions);
  app.decorate('builds', builds);

  if (ownsDb) {
    app.addHook('onClose', async () => {
      db.close();
    });
  }

  return app;
}

const SAFE_SEGMENT = /^[a-zA-Z0-9_-]+$/;

export function buildGamesApp(config: AppConfig): FastifyInstance {
  const buildsDir = path.resolve(config.dataDir, 'builds');
  fs.mkdirSync(buildsDir, { recursive: true });

  const gamesApp = Fastify({
    logger: {
      level: config.logLevel,
    },
  });

  gamesApp.get('/health', async () => ({
    status: 'ok',
    service: 'games',
  }));

  async function servePlayFile(
    projectId: string,
    versionNumber: string,
    relPath: string,
    reply: import('fastify').FastifyReply,
  ) {
    if (!SAFE_SEGMENT.test(projectId) || !/^\d+$/.test(versionNumber)) {
      return reply.status(400).send({
        error: { code: 'INVALID_PLAY_PATH', message: 'Invalid project or version identifier' },
      });
    }

    const decoded = decodeURIComponent(relPath);
    if (decoded.includes('\0') || decoded.includes('..') || decoded.includes('\\')) {
      return reply.status(403).send({
        error: { code: 'PATH_TRAVERSAL_BLOCKED', message: 'Path traversal is not allowed' },
      });
    }

    const cleanRel = decoded.replace(/^\/+/, '') || 'index.html';
    const baseDir = path.resolve(buildsDir, projectId, versionNumber);
    const targetFile = path.resolve(baseDir, cleanRel);

    if (targetFile !== baseDir && !targetFile.startsWith(baseDir + path.sep)) {
      return reply.status(403).send({
        error: { code: 'PATH_TRAVERSAL_BLOCKED', message: 'Path traversal is not allowed' },
      });
    }

    if (!fs.existsSync(targetFile) || !fs.statSync(targetFile).isFile()) {
      return reply.status(404).send({
        error: { code: 'FILE_NOT_FOUND', message: 'Game asset not found' },
      });
    }

    const ext = path.extname(targetFile).toLowerCase();
    const mime = MIME_TYPES[ext] ?? 'application/octet-stream';

    reply.header('Content-Security-Policy', GAME_CSP);
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Access-Control-Allow-Origin', '*');
    reply.type(mime);
    return reply.send(fs.readFileSync(targetFile));
  }

  gamesApp.get('/play/:projectId/:versionNumber', async (req, reply) => {
    const { projectId, versionNumber } = req.params as { projectId: string; versionNumber: string };
    return servePlayFile(projectId, versionNumber, 'index.html', reply);
  });

  gamesApp.get('/play/:projectId/:versionNumber/', async (req, reply) => {
    const { projectId, versionNumber } = req.params as { projectId: string; versionNumber: string };
    return servePlayFile(projectId, versionNumber, 'index.html', reply);
  });

  gamesApp.get('/play/:projectId/:versionNumber/*', async (req, reply) => {
    const params = req.params as { projectId: string; versionNumber: string; '*': string };
    return servePlayFile(params.projectId, params.versionNumber, params['*'] ?? 'index.html', reply);
  });

  return gamesApp;
}
