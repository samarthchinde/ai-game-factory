import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById } from '@ai-game-factory/gdl';
import { afterEach, describe, expect, it } from 'vitest';
import { buildApp, buildGamesApp } from './app.js';
import { loadConfig } from './config.js';
import { createRouterFromConfig } from './job-runner.js';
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

  function extractSessionCookie(setCookieHeader: string | string[] | undefined): string {
    const list = Array.isArray(setCookieHeader) ? setCookieHeader : setCookieHeader ? [setCookieHeader] : [];
    for (const c of list) {
      const first = c.split(';')[0] ?? '';
      if (first.startsWith('gf_session=')) return first;
    }
    return '';
  }

  async function setupAndAuthAdmin(
    app: ReturnType<typeof buildApp>,
    username = 'admin-test',
  ): Promise<{ headers: { cookie: string; 'x-csrf-token': string }; userId: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: {
        username,
        email: `${username}@studio.local`,
        displayName: 'Test Admin',
        password: 'StrongPassword123!',
      },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { user: { id: string }; csrfToken: string };
    const cookie = extractSessionCookie(res.headers['set-cookie']);
    return {
      headers: { cookie, 'x-csrf-token': body.csrfToken },
      userId: body.user.id,
    };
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
      expect(first).toEqual([
        '001_init.sql',
        '002_assets.sql',
        '003_asset_metadata.sql',
        '004_auth_and_ownership.sql',
        '005_login_activity.sql',
      ]);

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
          'assets',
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

      const { headers: authHeaders, userId } = await setupAndAuthAdmin(app);

      const project = projectRepo.create({
        name: 'Quiz Build Test',
        prompt: 'Test build',
        ownerId: userId,
      });
      versionRepo.create({
        projectId: project.id,
        specJson: JSON.stringify(tpl.spec),
        source: 'template',
      });

      const buildRes = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/versions/1/build`,
        headers: authHeaders,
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
      expect(playRes.headers['access-control-allow-origin']).toBe('*');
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

  describe('pipeline REST API & SSE', () => {
    const tempDirs: string[] = [];

    afterEach(() => {
      while (tempDirs.length > 0) {
        const d = tempDirs.pop();
        if (d && fs.existsSync(d)) {
          fs.rmSync(d, { recursive: true, force: true });
        }
      }
    });

    it('creates a project, runs 12-step MockProvider job, streams SSE, revises, edits spec, and approves', async () => {
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-api-pipe-'));
      tempDirs.push(dataDir);

      const db = createMemoryDb();
      const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATA_DIR: dataDir });
      const app = buildApp(config, { db });
      const { headers: authHeaders } = await setupAndAuthAdmin(app, 'intern-1');

      // GET /api/templates, /api/mechanics, /api/doctor
      const tplRes = await app.inject({ method: 'GET', url: '/api/templates', headers: authHeaders });
      expect(tplRes.statusCode).toBe(200);
      expect((tplRes.json() as { templates: unknown[] }).templates.length).toBe(11);

      const mechRes = await app.inject({ method: 'GET', url: '/api/mechanics', headers: authHeaders });
      expect(mechRes.statusCode).toBe(200);

      const docRes = await app.inject({ method: 'GET', url: '/api/doctor', headers: authHeaders });
      expect(docRes.statusCode).toBe(200);
      const docBody = docRes.json() as { provider: string; providerLabel: string; endpoint: string; checkedAt: string };
      expect(docBody.provider).toBe('mock');
      expect(docBody.providerLabel).toBe('Mock (Offline)');
      expect(docBody.endpoint).toBe('mock');
      expect(typeof docBody.checkedAt).toBe('string');

      // POST /api/projects
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/projects',
        headers: authHeaders,
        payload: { prompt: 'A two-minute quiz about Indian cities' },
      });
      expect(createRes.statusCode).toBe(201);
      const { project, jobId } = createRes.json() as { project: { id: string; createdBy: string }; jobId: string };
      expect(project.createdBy).toBe('intern-1');

      // Poll GET /api/jobs/:id until completed
      let jobStatus = 'queued';
      let steps: Array<{ name: string; status: string }> = [];
      for (let i = 0; i < 40; i++) {
        const jRes = await app.inject({ method: 'GET', url: `/api/jobs/${jobId}`, headers: authHeaders });
        const body = jRes.json() as { job: { status: string }; steps: Array<{ name: string; status: string }> };
        jobStatus = body.job.status;
        steps = body.steps;
        if (jobStatus === 'completed' || jobStatus === 'failed') break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(jobStatus).toBe('completed');
      expect(steps).toHaveLength(12);

      // SSE endpoint returns snapshot for completed job
      const sseRes = await app.inject({ method: 'GET', url: `/api/jobs/${jobId}/events`, headers: authHeaders });
      expect(sseRes.statusCode).toBe(200);
      expect(sseRes.headers['content-type']).toContain('text/event-stream');
      expect(sseRes.body).toContain('"type":"snapshot"');

      // GET /api/projects/:id
      const detailRes = await app.inject({ method: 'GET', url: `/api/projects/${project.id}`, headers: authHeaders });
      expect(detailRes.statusCode).toBe(200);
      const detail = detailRes.json() as {
        project: { status: string };
        playUrl: string;
        latestQa: { passed: boolean };
      };
      expect(detail.project.status).toBe('ready_for_review');
      expect(detail.playUrl).toContain(`/play/${project.id}/1/`);
      expect(detail.latestQa.passed).toBe(true);

      const assetsRes = await app.inject({ method: 'GET', url: `/api/projects/${project.id}/assets`, headers: authHeaders });
      expect(assetsRes.statusCode).toBe(200);
      expect((assetsRes.json() as { assets: unknown[] }).assets.length).toBeGreaterThan(0);

      const readyRes = await app.inject({ method: 'GET', url: `/api/projects/${project.id}/readiness`, headers: authHeaders });
      expect(readyRes.statusCode).toBe(200);
      expect((readyRes.json() as { ready: boolean }).ready).toBe(true);

      // Revise -> creates v2
      const revRes = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/revise`,
        headers: authHeaders,
        payload: { instruction: 'Make audio arcade and increase points' },
      });
      expect(revRes.statusCode).toBe(202);
      const { jobId: revJobId } = revRes.json() as { jobId: string };
      for (let i = 0; i < 40; i++) {
        const jRes = await app.inject({ method: 'GET', url: `/api/jobs/${revJobId}`, headers: authHeaders });
        if ((jRes.json() as { job: { status: string } }).job.status === 'completed') break;
        await new Promise((r) => setTimeout(r, 50));
      }

      // Manual spec PATCH -> creates v3
      const v2Res = await app.inject({ method: 'GET', url: `/api/projects/${project.id}/versions/2`, headers: authHeaders });
      expect(v2Res.statusCode).toBe(200);
      const v2Spec = JSON.parse((v2Res.json() as { version: { specJson: string } }).version.specJson);
      v2Spec.audio.preset = 'calm';
      const patchRes = await app.inject({
        method: 'PATCH',
        url: `/api/projects/${project.id}/versions/2/spec`,
        headers: authHeaders,
        payload: { spec: v2Spec },
      });
      expect(patchRes.statusCode).toBe(201);
      expect((patchRes.json() as { version: { number: number } }).version.number).toBe(3);

      // Export is blocked before human approval
      const blockedExport = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/versions/3/exports`,
        headers: authHeaders,
        payload: { targets: ['itch.io'], rightsReviewed: true },
      });
      expect(blockedExport.statusCode).toBe(403);

      // Human approve v3
      const approveRes = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/versions/3/review`,
        headers: authHeaders,
        payload: { decision: 'approve', notes: 'Looks great!', reviewer: 'intern-1' },
      });
      expect(approveRes.statusCode).toBe(201);
      expect((approveRes.json() as { project: { status: string } }).project.status).toBe('approved');

      // Export succeeds after approval
      const exportRes = await app.inject({
        method: 'POST',
        url: `/api/projects/${project.id}/versions/3/exports`,
        headers: authHeaders,
        payload: { targets: ['portal', 'itch.io', 'telegram'], rightsReviewed: true },
      });
      expect(exportRes.statusCode).toBe(201);
      const exportBody = exportRes.json() as { exports: Array<{ id: string; target: string }> };
      expect(exportBody.exports).toHaveLength(3);

      // Download ZIP
      const dlRes = await app.inject({
        method: 'GET',
        url: `/api/exports/${exportBody.exports[0]!.id}/download`,
        headers: authHeaders,
      });
      expect(dlRes.statusCode).toBe(200);
      expect(dlRes.headers['content-type']).toBe('application/zip');

      // Path-traversal check on export download
      db.prepare(
        `INSERT INTO exports (id, version_id, target, path, status, notes_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).run('bad-export', (v2Res.json() as { version: { id: string } }).version.id, 'web', path.join(dataDir, '..', 'evil.zip'), 'ready', null, new Date().toISOString());
      const badDl = await app.inject({ method: 'GET', url: '/api/exports/bad-export/download', headers: authHeaders });
      expect(badDl.statusCode).toBe(403);

      // Portal HTML page lists approved game
      const portalRes = await app.inject({ method: 'GET', url: '/portal' });
      expect(portalRes.statusCode).toBe(200);
      expect(portalRes.body).toContain('Parivestra Game Portal');

      // Analytics events & stats (preview excluded by default, unknown version ignored)
      const v3Id = (patchRes.json() as { version: { id: string } }).version.id;
      const evtRes = await app.inject({
        method: 'POST',
        url: '/api/events',
        payload: {
          events: [
            { versionId: v3Id, name: 'game_started', sessionId: 's1', platform: 'web', locale: 'en', ts: '2026-12-14T10:00:00Z' },
            { versionId: v3Id, name: 'game_finished', sessionId: 's1', platform: 'web', locale: 'en', ts: '2026-12-14T10:01:00Z', props: { score: 200 } },
            { versionId: v3Id, name: 'game_started', sessionId: 's2', platform: 'web', locale: 'hi', ts: '2026-12-14T10:02:00Z' },
            { versionId: v3Id, name: 'game_started', sessionId: 's3', platform: 'web', locale: 'en', ts: '2026-12-14T10:03:00Z' },
            { versionId: v3Id, name: 'game_started', sessionId: 's-prev', platform: 'preview', ts: '2026-12-14T10:04:00Z' },
            { versionId: 'unknown-ver', name: 'game_started', sessionId: 's-unk', platform: 'web', ts: '2026-12-14T10:05:00Z' },
          ],
        },
      });
      expect(evtRes.statusCode).toBe(202);
      expect(evtRes.json()).toEqual({ accepted: 5, ignored: 1 });

      const statsRes = await app.inject({ method: 'GET', url: `/api/projects/${project.id}/stats`, headers: authHeaders });
      expect(statsRes.statusCode).toBe(200);
      const statsBody = statsRes.json() as {
        plays: number;
        completions: number;
        completionRate: number;
        averageScore: number;
        insights: string[];
      };
      expect(statsBody.plays).toBe(3); // preview excluded
      expect(statsBody.completions).toBe(1);
      expect(statsBody.completionRate).toBeCloseTo(1 / 3);
      expect(statsBody.averageScore).toBe(200);
      expect(statsBody.insights.some((i) => i.includes('quit early'))).toBe(true);

      await app.close();
    }, 15_000);

    it('tests, persists, hot-swaps, redacts, and resets local LLM settings via API', async () => {
      const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-llm-cfg-'));
      tempDirs.push(dataDir);

      const db = createMemoryDb();
      const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATA_DIR: dataDir });
      const app = buildApp(config, { db });
      const { headers: authHeaders } = await setupAndAuthAdmin(app);

      // Test mock provider
      const testRes = await app.inject({
        method: 'POST',
        url: '/api/settings/llm/test',
        headers: authHeaders,
        payload: { provider: 'mock', model: 'mock-qwen3.5' },
      });
      expect(testRes.statusCode).toBe(200);
      expect((testRes.json() as { reachable: boolean }).reachable).toBe(true);

      // Save local OpenAI-compatible config with secret API key
      const secretKey = 'sk-unsloth-super-secret-test-key';
      const putRes = await app.inject({
        method: 'PUT',
        url: '/api/settings/llm',
        headers: authHeaders,
        payload: {
          provider: 'openai',
          baseUrl: 'http://127.0.0.1:59999/v1',
          model: 'unsloth/Qwen3.5-4B-GGUF',
          apiKey: secretKey,
        },
      });
      expect(putRes.statusCode).toBe(200);
      expect(putRes.body).not.toContain(secretKey);
      const putBody = putRes.json() as {
        provider: string;
        mainUrl: string;
        mainModel: string;
        hasMainKey: boolean;
        overrideActive: boolean;
      };
      expect(putBody.provider).toBe('openai');
      expect(putBody.mainUrl).toBe('http://127.0.0.1:59999/v1');
      expect(putBody.mainModel).toBe('unsloth/Qwen3.5-4B-GGUF');
      expect(putBody.hasMainKey).toBe(true);
      expect(putBody.overrideActive).toBe(true);

      // Persisted on disk and never echoed by /api/doctor
      expect(fs.existsSync(path.join(dataDir, 'llm-config.json'))).toBe(true);
      const docRes = await app.inject({ method: 'GET', url: '/api/doctor', headers: authHeaders });
      expect(docRes.statusCode).toBe(200);
      expect(docRes.body).not.toContain(secretKey);

      // Reset to .env defaults
      const resetRes = await app.inject({ method: 'DELETE', url: '/api/settings/llm', headers: authHeaders });
      expect(resetRes.statusCode).toBe(200);
      const resetBody = resetRes.json() as { provider: string; overrideActive: boolean };
      expect(resetBody.provider).toBe('mock');
      expect(resetBody.overrideActive).toBe(false);
      expect(fs.existsSync(path.join(dataDir, 'llm-config.json'))).toBe(false);

      await app.close();
    });

    it('throws LLM_NOT_CONFIGURED when provider is openai and main.url is empty (no silent mock fallback)', () => {
      const config = loadConfig({
        LLM_PROVIDER: 'mock',
        LLM_MAIN_URL: 'http://localhost:8888/v1',
        LLM_MAIN_MODEL: 'unsloth/Qwen3.5-4B-GGUF',
      });
      const brokenConfig = {
        ...config,
        llm: {
          ...config.llm,
          provider: 'openai' as const,
          main: {
            ...config.llm.main,
            url: '',
          },
        },
      };
      expect(() => createRouterFromConfig(brokenConfig, {} as never)).toThrow(/LLM_MAIN_URL/);
    });
  });
});

