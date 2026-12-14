import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, buildGamesApp } from './app.js';
import { loadConfig } from './config.js';
import { openDatabase, type SqliteDb } from './db/connection.js';
import { runMigrations } from './db/migrate.js';
import { ImmutableVersionError } from './errors.js';
import { SqliteProjectRepository } from './repositories/sqlite-project-repository.js';
import { SqliteVersionRepository } from './repositories/sqlite-version-repository.js';

describe('apps/server', () => {
  const openDbs: SqliteDb[] = [];

  afterEach(() => {
    while (openDbs.length > 0) {
      const db = openDbs.pop();
      if (db && db.open) {
        db.close();
      }
    }
  });

  function createMemoryDb(): SqliteDb {
    const db = openDatabase(':memory:');
    openDbs.push(db);
    return db;
  }

  describe('config validation', () => {
    it('loads valid defaults with mock provider and falls back review config to main', () => {
      const config = loadConfig({
        LLM_MAIN_URL: 'http://localhost:11434/v1',
        LLM_MAIN_MODEL: 'qwen3.5:4b',
        LLM_MAIN_KEY: 'test-key',
      });

      expect(config.port).toBe(8787);
      expect(config.gamesPort).toBe(8788);
      expect(config.llm.provider).toBe('mock');
      expect(config.llm.review.url).toBe('http://localhost:11434/v1');
      expect(config.llm.review.model).toBe('qwen3.5:4b');
      expect(config.llm.review.key).toBe('test-key');
    });

    it('rejects invalid port and missing LLM_MAIN_URL when provider is openai', () => {
      expect(() => loadConfig({ PORT: '99999' })).toThrow(/Invalid environment configuration/);
      expect(() => loadConfig({ LLM_PROVIDER: 'openai' })).toThrow(/LLM_MAIN_URL/);
      expect(() => loadConfig({ PORT: '8787', GAMES_PORT: '8787' })).toThrow(/GAMES_PORT/);
    });
  });

  describe('migrations', () => {
    it('runs migrations idempotently and creates all required tables', () => {
      const db = createMemoryDb();
      const first = runMigrations(db);
      expect(first).toEqual(['001_init.sql']);

      const second = runMigrations(db);
      expect(second).toEqual([]);

      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
        .all() as Array<{ name: string }>;
      const tableNames = tables.map((t) => t.name);

      expect(tableNames).toEqual(
        expect.arrayContaining([
          'projects',
          'versions',
          'builds',
          'qa_reports',
          'reviews',
          'exports',
          'jobs',
          'job_steps',
          'agent_runs',
          'events',
          'schema_migrations',
        ]),
      );
    });
  });

  describe('health route', () => {
    it('returns ok status and db ok via Fastify inject', async () => {
      const db = createMemoryDb();
      const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent' });
      const app = buildApp(config, { db });

      const res = await app.inject({
        method: 'GET',
        url: '/api/health',
      });

      expect(res.statusCode).toBe(200);
      const body = res.json() as {
        status: string;
        version: string;
        uptimeSeconds: number;
        db: string;
      };
      expect(body.status).toBe('ok');
      expect(body.db).toBe('ok');
      expect(typeof body.version).toBe('string');
      expect(typeof body.uptimeSeconds).toBe('number');

      await app.close();
    });
  });

  describe('project and version repositories', () => {
    it('creates, retrieves, lists projects and auto-increments version numbers', () => {
      const db = createMemoryDb();
      runMigrations(db);

      const projectRepo = new SqliteProjectRepository(db);
      const versionRepo = new SqliteVersionRepository(db);

      const created = projectRepo.create({
        name: 'Indian Cities Quiz',
        prompt: 'A two-minute quiz about Indian cities',
      });
      expect(created.id).toBeTruthy();
      expect(created.status).toBe('draft');

      const fetched = projectRepo.getById(created.id);
      expect(fetched).toEqual(created);
      expect(projectRepo.list()).toHaveLength(1);

      expect(versionRepo.getNextVersionNumber(created.id)).toBe(1);
      const v1 = versionRepo.create({
        projectId: created.id,
        specJson: '{"title":"v1"}',
        source: 'agent',
      });
      expect(v1.number).toBe(1);
      expect(v1.parentVersionId).toBeNull();

      expect(versionRepo.getNextVersionNumber(created.id)).toBe(2);
      const v2 = versionRepo.create({
        projectId: created.id,
        specJson: '{"title":"v2"}',
        parentVersionId: v1.id,
        source: 'human',
      });
      expect(v2.number).toBe(2);
      expect(v2.parentVersionId).toBe(v1.id);

      const allVersions = versionRepo.listByProject(created.id);
      expect(allVersions.map((v) => v.number)).toEqual([1, 2]);
      expect(versionRepo.getById(v2.id)).toEqual(v2);
    });

    it('rejects any attempt to mutate a saved version', () => {
      const db = createMemoryDb();
      runMigrations(db);

      const projectRepo = new SqliteProjectRepository(db);
      const versionRepo = new SqliteVersionRepository(db);

      const project = projectRepo.create({
        name: 'Immutable Test',
        prompt: 'Test immutability',
      });
      const v1 = versionRepo.create({
        projectId: project.id,
        specJson: '{"title":"v1"}',
        source: 'template',
      });

      expect(() => versionRepo.update(v1.id)).toThrow(ImmutableVersionError);
      expect(() =>
        db.prepare('UPDATE versions SET spec_json = ? WHERE id = ?').run('{"title":"hacked"}', v1.id),
      ).toThrow(/immutable/);
    });
  });

  describe('build & play serving', () => {
    const tempDirs: string[] = [];

    afterEach(() => {
      while (tempDirs.length > 0) {
        const d = tempDirs.pop();
        if (d && fs.existsSync(d)) {
          fs.rmSync(d, { recursive: true, force: true });
        }
      }
    });

    it('builds a version via API, serves it on gamesApp with security headers, and blocks path traversal', async () => {
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-server-build-'));
      tempDirs.push(dataDir);

      const db = createMemoryDb();
      const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATA_DIR: dataDir });
      const app = buildApp(config, { db });
      const gamesApp = buildGamesApp(config);

      const projectRepo = new SqliteProjectRepository(db);
      const versionRepo = new SqliteVersionRepository(db);
      const tpl = getTemplateById('quiz')!;

      const project = projectRepo.create({
        name: 'Quiz Build Test',
        prompt: 'Test build',
      });
      versionRepo.create({
        projectId: project.id,
        specJson: JSON.stringify(tpl.spec),
        source: 'template',
      });

      const buildRes = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/versions/1/build`,
      });
      expect(buildRes.statusCode).toBe(201);
      const buildBody = buildRes.json() as { hash: string; playUrl: string; files: string[] };
      expect(buildBody.hash).toBeTruthy();
      expect(buildBody.playUrl).toContain(`/play/${project.id}/1/`);
      expect(buildBody.files).toContain('index.html');

      const playRes = await gamesApp.inject({
        method: 'GET',
        url: `/play/${project.id}/1/`,
      });
      expect(playRes.statusCode).toBe(200);
      expect(playRes.headers['content-security-policy']).toContain("default-src 'none'");
      expect(playRes.headers['x-content-type-options']).toBe('nosniff');
      expect(playRes.body).toContain('runtime.js');

      const traversal1 = await gamesApp.inject({
        method: 'GET',
        url: `/play/${project.id}/1/..%2f..%2ffactory.db`,
      });
      expect(traversal1.statusCode).toBe(403);

      const traversal2 = await gamesApp.inject({
        method: 'GET',
        url: `/play/${project.id}/1/../../secret.txt`,
      });
      expect([403, 404]).toContain(traversal2.statusCode);

      await gamesApp.close();
      await app.close();
    });
  });
});

