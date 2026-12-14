import fs from 'node:fs';
import path from 'node:path';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { AppConfig } from './config.js';
import { openDatabase, type SqliteDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { AppError, type ApiErrorBody } from './errors.js';
import { SqliteProjectRepository } from './repositories/sqlite-project-repository.js';
import { SqliteVersionRepository } from './repositories/sqlite-version-repository.js';
import type { ProjectRepository, VersionRepository } from './repositories/types.js';

export const SERVER_VERSION = '0.1.0';

export interface BuildAppOptions {
  db?: SqliteDb;
  migrationsDir?: string;
}

export interface ServerContext {
  app: FastifyInstance;
  db: SqliteDb;
  projects: ProjectRepository;
  versions: VersionRepository;
}

export function buildApp(config: AppConfig, options: BuildAppOptions = {}): FastifyInstance {
  const ownsDb = !options.db;
  const db = options.db ?? openDatabase(path.join(config.dataDir, 'factory.db'));
  runMigrations(db, options.migrationsDir);

  const projects = new SqliteProjectRepository(db);
  const versions = new SqliteVersionRepository(db);

  const app = Fastify({
    logger: {
      level: config.logLevel,
      redact: ['req.headers.authorization'],
    },
  });

  app.register(cors, {
    origin: config.nodeEnv === 'test' ? true : config.webOrigin,
    credentials: true,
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

  if (ownsDb) {
    app.addHook('onClose', async () => {
      db.close();
    });
  }

  return app;
}

export function buildGamesApp(config: AppConfig): FastifyInstance {
  const buildsDir = path.join(config.dataDir, 'builds');
  fs.mkdirSync(buildsDir, { recursive: true });

  const gamesApp = Fastify({
    logger: {
      level: config.logLevel,
    },
  });

  gamesApp.register(fastifyStatic, {
    root: buildsDir,
    prefix: '/',
  });

  gamesApp.get('/health', async () => ({
    status: 'ok',
    service: 'games',
  }));

  return gamesApp;
}

