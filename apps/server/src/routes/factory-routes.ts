import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  checkPublishReadiness,
  EXPORT_TARGETS,
  exportGame,
  listTargetMetadata,
  rightsCheck,
  type ExportTarget,
} from '@ai-game-factory/adapters';
import { extractFallbackTitle, getImageProviderStatus } from '@ai-game-factory/agents';
import { compile } from '@ai-game-factory/compiler';
import { GameFactory3AAdapter } from '@ai-game-factory/gamefactory-3a';
import {
  getTemplateById,
  loadTemplates,
  normalizeSpec,
  validateSpec,
  type GdlSpec,
} from '@ai-game-factory/gdl';
import { runGates } from '@ai-game-factory/qa';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  assertProjectOwnership,
  requireAdminUser,
  requireAuthUser,
} from '../auth/middleware.js';
import type { AppConfig } from '../config.js';
import { AppError } from '../errors.js';
import { createRouterFromConfig, type JobEventPayload, type JobRunner } from '../job-runner.js';
import {
  clearPersistedLlmConfig,
  hasPersistedLlmConfig,
  savePersistedLlmConfig,
  testLlmCandidate,
} from '../llm-settings.js';
import { IpRateLimiter } from '../rate-limit.js';
import type { SqliteBuildRepository } from '../repositories/sqlite-build-repository.js';
import type { SqlitePipelineRepository } from '../repositories/sqlite-pipeline-repository.js';
import type { SqliteProjectRepository } from '../repositories/sqlite-project-repository.js';
import type { SqliteVersionRepository } from '../repositories/sqlite-version-repository.js';

const createProjectSchema = z
  .object({
    prompt: z.string().trim().min(1).max(2000).optional(),
    templateId: z.string().trim().min(1).optional(),
    options: z
      .object({
        title: z.string().trim().max(100).optional(),
        mechanic: z
          .enum(['auto', 'quiz', 'guess', 'match', 'dodge', 'race', 'stack', 'draw', 'platformer', 'tower-defense', 'prototype3d'])
          .optional(),
        gameType: z.enum(['auto', '2d', '3d-prototype']).optional(),
        artStyle: z
          .enum(['auto', 'cartoon', 'pixel', 'minimalist', 'fantasy', 'futuristic', 'casual'])
          .optional(),
        difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
        locales: z.array(z.string().min(2).max(10)).min(1).max(5).optional(),
        audience: z.string().max(120).optional(),
        audioEnabled: z.boolean().optional(),
        animationEnabled: z.boolean().optional(),
        visualPolishEnabled: z.boolean().optional(),
      })
      .optional(),
  })
  .refine((v) => Boolean(v.prompt || v.templateId), {
    message: 'Either prompt or templateId is required',
  });

const reviseSchema = z.object({
  instruction: z.string().trim().min(1).max(2000),
  fromVersion: z.number().int().positive().optional(),
});

const reviewSchema = z.object({
  decision: z.enum(['approve', 'changes_requested']),
  notes: z.string().max(2000).default(''),
  reviewer: z.string().trim().min(1).max(100),
});

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

const exportSchema = z.object({
  targets: z.array(z.enum(EXPORT_TARGETS)).min(1),
  rightsReviewed: z.boolean().default(false),
  overrideReason: z.string().trim().max(500).optional(),
});

const eventsBatchSchema = z.object({
  events: z
    .array(
      z.object({
        versionId: z.string().min(1).max(120),
        name: z.enum([
          'game_started',
          'level_started',
          'level_completed',
          'game_finished',
          'game_replayed',
          'game_paused',
          'game_resumed',
        ]),
        sessionId: z.string().min(1).max(120),
        platform: z.string().min(1).max(40).default('web'),
        locale: z.string().max(16).optional(),
        device: z.string().max(40).optional(),
        ts: z.string().min(1).max(64),
        props: z.record(z.unknown()).optional(),
      }),
    )
    .min(1)
    .max(50),
});

const llmTestSchema = z.object({
  provider: z.enum(['openai', 'mock']),
  baseUrl: z.string().trim().max(300).optional(),
  model: z.string().trim().max(200).default('local-model'),
  apiKey: z.string().max(500).optional(),
  useSavedKey: z.boolean().default(true),
});

const llmUpdateSchema = z
  .object({
    provider: z.enum(['openai', 'mock']),
    baseUrl: z.string().trim().max(300).optional(),
    model: z.string().trim().min(1).max(200),
    apiKey: z.string().max(500).optional(),
    keepExistingKey: z.boolean().default(true),
    review: z
      .object({
        enabled: z.boolean().default(false),
        baseUrl: z.string().trim().max(300).optional(),
        model: z.string().trim().max(200).optional(),
        apiKey: z.string().max(500).optional(),
        keepExistingKey: z.boolean().default(true),
      })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.provider === 'openai') {
      if (!data.baseUrl) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['baseUrl'],
          message: 'Endpoint URL is required when provider is openai',
        });
      } else {
        try {
          const parsed = new URL(data.baseUrl);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Invalid protocol');
          }
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['baseUrl'],
            message: 'Endpoint URL must be a valid http:// or https:// URL',
          });
        }
      }
    }
    if (data.review?.enabled && data.review.baseUrl) {
      try {
        const parsed = new URL(data.review.baseUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          throw new Error('Invalid protocol');
        }
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['review', 'baseUrl'],
          message: 'Reviewer URL must be a valid http:// or https:// URL',
        });
      }
    }
  });

export interface FactoryRouteDeps {
  config: AppConfig;
  initialLlmDefaults: AppConfig['llm'];
  projects: SqliteProjectRepository;
  versions: SqliteVersionRepository;
  builds: SqliteBuildRepository;
  pipelineRepo: SqlitePipelineRepository;
  jobRunner: JobRunner;
}

export function registerFactoryRoutes(app: FastifyInstance, deps: FactoryRouteDeps): void {
  const { config, initialLlmDefaults, projects, versions, builds, pipelineRepo, jobRunner } = deps;
  const gamesBaseUrl = `http://localhost:${config.gamesPort}`;
  const playUrlFor = (projectId: string, versionNumber: number) =>
    `${gamesBaseUrl}/play/${projectId}/${versionNumber}/`;
  const genLimiter = new IpRateLimiter(config.nodeEnv === 'test' ? 1000 : 20, 60_000);
  const eventsLimiter = new IpRateLimiter(config.nodeEnv === 'test' ? 1000 : 120, 60_000);

  app.post('/api/projects', async (req, reply) => {
    genLimiter.check(req.ip);
    const { user } = requireAuthUser(req);
    const parsed = createProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid project input', parsed.error.issues);
    }

    const { prompt, templateId, options } = parsed.data;
    let projectName = 'New Game';
    if (templateId) {
      const tpl = getTemplateById(templateId);
      if (!tpl) {
        throw new AppError(404, 'TEMPLATE_NOT_FOUND', `Template "${templateId}" not found`);
      }
      projectName = tpl.name;
    } else if (options?.title?.trim()) {
      projectName = options.title.trim();
    } else if (prompt) {
      projectName = extractFallbackTitle(prompt);
    }

    const project = projects.create({
      name: projectName,
      prompt: prompt ?? `Template: ${templateId}`,
      status: 'generating',
      createdBy: user.username,
      ownerId: user.id,
    });

    const jobId = jobRunner.enqueueGenerate({
      projectId: project.id,
      prompt,
      templateId,
      options,
    });

    return reply.status(201).send({ project, jobId });
  });

  app.get('/api/projects', async (req) => {
    const { user } = requireAuthUser(req);
    const parsed = paginationSchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid pagination query', parsed.error.issues);
    }
    const all = projects.listByOwner(user.id);
    const { limit, offset } = parsed.data;
    return {
      items: all.slice(offset, offset + limit),
      total: all.length,
      limit,
      offset,
    };
  });

  app.get('/api/projects/:id', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const project = assertProjectOwnership(projects, id, user);

    const projectVersions = versions.listByProject(id);
    const latestVersion = projectVersions[projectVersions.length - 1] ?? null;
    const latestBuild = latestVersion ? builds.getLatestByVersionId(latestVersion.id) : null;
    const latestQa = latestBuild ? pipelineRepo.getLatestQaByBuildId(latestBuild.id) : null;
    const reviews = latestVersion ? pipelineRepo.listReviewsByVersionId(latestVersion.id) : [];
    const jobs = pipelineRepo.listJobsByProject(id);
    const latestJobSteps = jobs[0] ? pipelineRepo.listJobSteps(jobs[0].id) : [];

    return {
      project,
      versions: projectVersions,
      latestVersion,
      latestBuild,
      latestQa,
      reviews,
      jobs,
      latestJobSteps,
      playUrl: latestVersion ? playUrlFor(id, latestVersion.number) : null,
    };
  });

  app.get('/api/projects/:id/versions/:n', async (req) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const num = Number(n);
    const version = versions.getByProjectAndNumber(id, num);
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }
    const build = builds.getLatestByVersionId(version.id);
    const qa = build ? pipelineRepo.getLatestQaByBuildId(build.id) : null;
    const reviews = pipelineRepo.listReviewsByVersionId(version.id);

    return {
      version,
      build,
      qa,
      reviews,
      playUrl: playUrlFor(id, num),
    };
  });

  app.patch('/api/projects/:id/versions/:n/spec', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const parent = versions.getByProjectAndNumber(id, Number(n));
    if (!parent) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }

    const body = req.body as { spec?: unknown };
    const rawSpec = body?.spec ?? req.body;
    const { spec } = normalizeSpec(rawSpec);
    const val = validateSpec(spec);
    if (!val.ok) {
      throw new AppError(400, 'SPEC_VALIDATION_FAILED', 'Edited spec failed validation', val.issues);
    }

    const nextVersion = versions.create({
      projectId: id,
      specJson: JSON.stringify(spec),
      parentVersionId: parent.id,
      source: 'human',
    });

    const outDir = path.join(config.dataDir, 'builds', id, String(nextVersion.number));
    const compiled = await compile(spec, {
      outDir,
      versionId: nextVersion.id,
      assetsDir: path.join(config.dataDir, 'assets'),
      analyticsUrl: `${config.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
    });
    const build = builds.create({
      versionId: nextVersion.id,
      path: outDir,
      hash: compiled.hash,
      sizeBytes: compiled.sizeBytes,
      status: 'built',
    });
    const qaReport = await runGates(outDir, spec, { browser: config.qaBrowser === 'on' });
    const qa = pipelineRepo.saveQaReport(build.id, qaReport.passed, qaReport);

    return reply.status(201).send({
      version: nextVersion,
      build,
      qa,
      playUrl: playUrlFor(id, nextVersion.number),
    });
  });

  app.post('/api/projects/:id/revise', async (req, reply) => {
    genLimiter.check(req.ip);
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    assertProjectOwnership(projects, id, user);

    const parsed = reviseSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid revise request', parsed.error.issues);
    }

    const allVersions = versions.listByProject(id);
    const targetVersion = parsed.data.fromVersion
      ? versions.getByProjectAndNumber(id, parsed.data.fromVersion)
      : allVersions[allVersions.length - 1];
    if (!targetVersion) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'No base version found to revise');
    }

    const baseSpec = JSON.parse(targetVersion.specJson) as GdlSpec;
    const jobId = jobRunner.enqueueRevise({
      projectId: id,
      baseSpec,
      parentVersionId: targetVersion.id,
      instruction: parsed.data.instruction,
    });

    return reply.status(202).send({ jobId });
  });

  app.post('/api/projects/:id/versions/:n/rebuild', async (req) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const num = Number(n);
    const version = versions.getByProjectAndNumber(id, num);
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }
    const spec = JSON.parse(version.specJson) as GdlSpec;
    const outDir = path.join(config.dataDir, 'builds', id, String(num));
    const compiled = await compile(spec, {
      outDir,
      versionId: version.id,
      assetsDir: path.join(config.dataDir, 'assets'),
      analyticsUrl: `${config.publicBaseUrl.replace(/\/+$/, '')}/api/events`,
    });
    const build = builds.create({
      versionId: version.id,
      path: outDir,
      hash: compiled.hash,
      sizeBytes: compiled.sizeBytes,
      status: 'built',
    });
    const qaReport = await runGates(outDir, spec, { browser: config.qaBrowser === 'on' });
    const qa = pipelineRepo.saveQaReport(build.id, qaReport.passed, qaReport);

    return { build, qa, playUrl: playUrlFor(id, num) };
  });

  app.post('/api/projects/:id/versions/:n/review', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const version = versions.getByProjectAndNumber(id, Number(n));
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }

    const parsed = reviewSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid review body', parsed.error.issues);
    }

    const review = pipelineRepo.saveReview({
      versionId: version.id,
      decision: parsed.data.decision,
      notes: parsed.data.notes,
      reviewer: parsed.data.reviewer,
    });

    const nextStatus = parsed.data.decision === 'approve' ? 'approved' : 'changes_requested';
    pipelineRepo.updateProject(id, { status: nextStatus });

    return reply.status(201).send({
      review,
      project: projects.getById(id),
    });
  });

  app.get('/api/jobs/:id', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const job = pipelineRepo.getJob(id);
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', `Job "${id}" not found`);
    }
    assertProjectOwnership(projects, job.projectId, user);
    const steps = pipelineRepo.listJobSteps(id);
    return { job, steps };
  });

  app.get('/api/jobs/:id/events', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const job = pipelineRepo.getJob(id);
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', `Job "${id}" not found`);
    }
    assertProjectOwnership(projects, job.projectId, user);

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    const send = (payload: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    const existingSteps = pipelineRepo.listJobSteps(id);
    send({ type: 'snapshot', job, steps: existingSteps });

    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      reply.raw.end();
      return;
    }

    const heartbeat = setInterval(() => {
      if (!reply.raw.writableEnded) {
        reply.raw.write(': keepalive\n\n');
      }
    }, 15_000);

    const cleanup = () => {
      clearInterval(heartbeat);
      jobRunner.emitter.off(`job:${id}`, onEvent);
    };

    const onEvent = (evt: JobEventPayload) => {
      send(evt);
      if (evt.type === 'job' && (evt.status === 'completed' || evt.status === 'failed' || evt.status === 'cancelled')) {
        cleanup();
        reply.raw.end();
      }
    };

    jobRunner.emitter.on(`job:${id}`, onEvent);
    req.raw.on('close', cleanup);
  });

  app.post('/api/jobs/:id/retry', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const job = pipelineRepo.getJob(id);
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', `Job "${id}" not found`);
    }
    assertProjectOwnership(projects, job.projectId, user);
    const newJobId = jobRunner.retry(id);
    if (!newJobId) {
      throw new AppError(404, 'JOB_NOT_FOUND', `Job "${id}" not found`);
    }
    return reply.status(202).send({ jobId: newJobId });
  });

  app.post('/api/jobs/:id/cancel', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const job = pipelineRepo.getJob(id);
    if (!job) {
      throw new AppError(404, 'JOB_NOT_FOUND', `Job "${id}" not found`);
    }
    assertProjectOwnership(projects, job.projectId, user);
    const ok = jobRunner.cancel(id);
    if (!ok) {
      throw new AppError(400, 'JOB_CANNOT_CANCEL', `Job "${id}" cannot be cancelled`);
    }
    return { ok: true, job: pipelineRepo.getJob(id) };
  });

  app.get('/api/templates', async () => {
    const templates = loadTemplates().map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      mechanic: t.mechanic,
      locales: t.spec.identity.locales,
    }));
    return { templates };
  });

  app.get('/api/mechanics', async () => ({
    mechanics: [
      { id: 'quiz', name: 'Quiz', description: 'Timed multiple-choice questions with streaks', status: 'ready' },
      { id: 'guess', name: 'Guess', description: 'Progressive clue guessing game', status: 'ready' },
      { id: 'match', name: 'Match', description: 'Memory & pair matching cards', status: 'ready' },
      { id: 'dodge', name: 'Dodge', description: 'Arcade falling-object reflex game', status: 'ready' },
      { id: 'race', name: 'Arcade Racing', description: '3-circuit racing with drift, nitro, opponents & laps', status: 'ready' },
      { id: 'platformer', name: '2D Platformer', description: 'Side-scrolling jump, stomp enemies & collect coins', status: 'ready' },
      { id: 'tower-defense', name: 'Tower Defense', description: 'Build towers along paths to stop monster waves', status: 'ready' },
      { id: 'stack', name: 'Stack', description: 'Timing tower-stacking game', status: 'ready' },
      { id: 'draw', name: 'Draw', description: 'Solo sketch prompt challenge (no AI judging in v1)', status: 'ready' },
    ],
  }));

  async function buildDoctorPayload() {
    let llmReachable = config.llm.provider === 'mock';
    let availableModels: string[] = [];
    let llmError: string | null = null;

    try {
      availableModels = await jobRunner.router.main.listModels();
      llmReachable = true;
    } catch (err) {
      llmReachable = false;
      llmError = err instanceof Error ? err.message : String(err);
    }

    let playwrightInstalled = false;
    try {
      const req = createRequire(import.meta.url);
      const pw = req('playwright') as { chromium?: { executablePath(): string } };
      const bundled = pw?.chromium?.executablePath();
      const fallbacks = [
        process.env.PLAYWRIGHT_EXECUTABLE_PATH,
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        '/usr/bin/google-chrome',
      ].filter((p): p is string => Boolean(p));
      playwrightInstalled = Boolean(
        pw?.chromium && ((bundled && fs.existsSync(bundled)) || fallbacks.some((p) => fs.existsSync(p))),
      );
    } catch {
      playwrightInstalled = false;
    }

    const imageProvider = await getImageProviderStatus();
    const gameFactory3A = await new GameFactory3AAdapter().probeCapabilities();

    const rawUrl = config.llm.main.url ?? '';
    let endpoint = 'mock';
    if (config.llm.provider === 'openai' && rawUrl) {
      try {
        const u = new URL(rawUrl);
        endpoint = `${u.host}${u.pathname.replace(/\/+$/, '')}`;
      } catch {
        endpoint = rawUrl;
      }
    }

    const modelLower = jobRunner.router.main.model.toLowerCase();
    const providerLabel =
      config.llm.provider === 'mock'
        ? 'Mock (Offline)'
        : modelLower.includes('unsloth') || endpoint.includes(':8888')
          ? 'Unsloth'
          : endpoint.includes(':11434')
            ? 'Ollama'
            : endpoint.includes(':8080')
              ? 'llama.cpp'
              : 'OpenAI-Compatible';

    return {
      provider: config.llm.provider,
      providerLabel,
      endpoint,
      mainUrl: config.llm.main.url ?? '',
      reviewUrl: config.llm.review.url ?? '',
      hasMainKey: Boolean(config.llm.main.key),
      hasReviewKey: Boolean(config.llm.review.key),
      overrideActive: hasPersistedLlmConfig(config.dataDir),
      mainModel: jobRunner.router.main.model,
      reviewModel: jobRunner.router.review.model,
      reviewerIndependent: jobRunner.router.reviewerIndependent,
      llmReachable,
      availableModels,
      llmError,
      checkedAt: new Date().toISOString(),
      playwrightInstalled,
      qaBrowser: config.qaBrowser,
      imageProvider,
      gameFactory3A,
    };
  }

  app.get('/api/doctor', async () => buildDoctorPayload());

  app.post('/api/settings/llm/test', async (req) => {
    const parsed = llmTestSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid LLM test configuration', parsed.error.issues);
    }
    const { provider, baseUrl, model, apiKey, useSavedKey } = parsed.data;
    const trimmedKey = apiKey?.trim() ?? '';
    const effectiveKey = trimmedKey.length > 0 ? trimmedKey : useSavedKey ? config.llm.main.key : '';
    const effectiveUrl = baseUrl?.trim() || config.llm.main.url;

    return testLlmCandidate({
      provider,
      baseUrl: effectiveUrl,
      model: model || config.llm.main.model,
      apiKey: effectiveKey,
    });
  });

  app.put('/api/settings/llm', async (req) => {
    requireAdminUser(req);
    const parsed = llmUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid LLM configuration', parsed.error.issues);
    }
    const data = parsed.data;
    const trimmedMainKey = data.apiKey?.trim() ?? '';
    const nextMainKey =
      trimmedMainKey.length > 0
        ? trimmedMainKey
        : data.keepExistingKey
          ? config.llm.main.key
          : '';
    const nextMainUrl =
      data.provider === 'openai'
        ? (data.baseUrl?.trim().replace(/\/+$/, '') ?? config.llm.main.url)
        : config.llm.main.url;

    const reviewEnabled = Boolean(data.review?.enabled && data.provider === 'openai');
    const trimmedReviewKey = data.review?.apiKey?.trim() ?? '';
    const nextReviewKey = reviewEnabled
      ? trimmedReviewKey.length > 0
        ? trimmedReviewKey
        : data.review?.keepExistingKey !== false
          ? config.llm.review.key || nextMainKey
          : ''
      : nextMainKey;

    config.llm.provider = data.provider;
    config.llm.main = {
      url: nextMainUrl,
      model: data.model.trim(),
      key: nextMainKey,
    };
    config.llm.review = reviewEnabled
      ? {
          url: data.review?.baseUrl?.trim().replace(/\/+$/, '') || nextMainUrl,
          model: data.review?.model?.trim() || data.model.trim(),
          key: nextReviewKey,
        }
      : {
          url: nextMainUrl,
          model: data.model.trim(),
          key: nextMainKey,
        };

    savePersistedLlmConfig(config.dataDir, config.llm);
    jobRunner.updateRouter(createRouterFromConfig(config, pipelineRepo));
    req.log.info(
      { provider: config.llm.provider, mainModel: config.llm.main.model, hasMainKey: Boolean(nextMainKey) },
      'Updated local LLM configuration via UI',
    );

    return buildDoctorPayload();
  });

  app.delete('/api/settings/llm', async (req) => {
    requireAdminUser(req);
    clearPersistedLlmConfig(config.dataDir);
    config.llm.provider = initialLlmDefaults.provider;
    config.llm.main = { ...initialLlmDefaults.main };
    config.llm.review = { ...initialLlmDefaults.review };
    jobRunner.updateRouter(createRouterFromConfig(config, pipelineRepo));
    req.log.info({ provider: config.llm.provider }, 'Reset LLM configuration to .env defaults');
    return buildDoctorPayload();
  });

  app.get('/api/projects/:id/versions/:n/screenshots/:name', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id, n, name } = req.params as { id: string; n: string; name: string };
    assertProjectOwnership(projects, id, user);
    const allowed = new Set(['menu.png', 'play.png', 'results.png']);
    if (!allowed.has(name)) {
      throw new AppError(400, 'INVALID_SCREENSHOT', 'Invalid screenshot name');
    }
    const version = versions.getByProjectAndNumber(id, Number(n));
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }
    const shotPath = path.resolve(config.dataDir, 'screenshots', id, `v${n}`, name);
    const baseRoot = path.resolve(config.dataDir, 'screenshots');
    if (!shotPath.startsWith(baseRoot) || !fs.existsSync(shotPath)) {
      throw new AppError(404, 'SCREENSHOT_NOT_FOUND', `Screenshot ${name} not found`);
    }
    reply.header('Content-Type', 'image/png');
    return reply.send(fs.createReadStream(shotPath));
  });

  app.get('/api/export-targets', async () => ({
    targets: listTargetMetadata(),
  }));

  app.get('/api/projects/:id/versions/:n/exports', async (req) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const version = versions.getByProjectAndNumber(id, Number(n));
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }
    return { exports: pipelineRepo.listExportsByVersionId(version.id) };
  });

  app.post('/api/projects/:id/versions/:n/exports', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id, n } = req.params as { id: string; n: string };
    assertProjectOwnership(projects, id, user);
    const num = Number(n);
    const version = versions.getByProjectAndNumber(id, num);
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', `Version ${n} not found`);
    }

    const parsed = exportSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid export request', parsed.error.issues);
    }

    const { targets, rightsReviewed, overrideReason } = parsed.data;
    if (!rightsReviewed) {
      throw new AppError(400, 'RIGHTS_NOT_REVIEWED', 'Please review and confirm the rights notes before exporting');
    }

    const reviews = pipelineRepo.listReviewsByVersionId(version.id);
    const approved = reviews.some((r) => r.decision === 'approve');
    const latestBuild = builds.getLatestByVersionId(version.id);
    if (!latestBuild) {
      throw new AppError(400, 'BUILD_MISSING', 'Version has not been compiled yet');
    }
    const latestQa = pipelineRepo.getLatestQaByBuildId(latestBuild.id);
    const qaFailed = latestQa ? !latestQa.passed : false;

    if ((!approved || qaFailed) && !overrideReason) {
      throw new AppError(
        403,
        'EXPORT_BLOCKED',
        'Export requires a human approval review and non-failing QA (or an explicit overrideReason).',
      );
    }

    if (overrideReason) {
      req.log.warn({ projectId: id, versionNumber: num, overrideReason }, 'Export override used');
    }

    const spec = JSON.parse(version.specJson) as GdlSpec;
    const rightsNotes = rightsCheck(spec, targets as ExportTarget[]);
    const outDir = path.join(config.dataDir, 'exports', id, String(num));

    const results = [];
    for (const target of targets) {
      const exported = await exportGame({
        versionId: version.id,
        projectId: id,
        versionNumber: num,
        buildDir: latestBuild.path,
        outDir,
        target,
        spec,
        playUrl: playUrlFor(id, num),
      });
      const saved = pipelineRepo.saveExport({
        versionId: version.id,
        target,
        path: exported.zipPath,
        status: exported.status,
        notesJson: JSON.stringify({
          notes: exported.notes,
          checklist: exported.checklist,
          files: exported.files,
          overrideReason: overrideReason ?? null,
        }),
      });
      results.push(saved);
    }

    return reply.status(201).send({ exports: results, rightsNotes });
  });

  app.get('/api/exports/:id/download', async (req, reply) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    const record = pipelineRepo.getExportById(id);
    if (!record) {
      throw new AppError(404, 'EXPORT_NOT_FOUND', `Export "${id}" not found`);
    }
    const version = versions.getById(record.versionId);
    if (!version) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'Export version not found');
    }
    assertProjectOwnership(projects, version.projectId, user);

    const exportsRoot = path.resolve(config.dataDir, 'exports');
    const resolved = path.resolve(record.path);
    if (!resolved.startsWith(exportsRoot + path.sep)) {
      throw new AppError(403, 'PATH_TRAVERSAL_BLOCKED', 'Export path is outside the allowed exports directory');
    }

    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      throw new AppError(404, 'FILE_NOT_FOUND', 'Export ZIP file not found on disk');
    }

    reply.header('Content-Type', 'application/zip');
    reply.header('Content-Disposition', `attachment; filename="${path.basename(resolved)}"`);
    return reply.send(fs.readFileSync(resolved));
  });

  app.get('/portal', async (_req, reply) => {
    const approved = projects.list().filter((p) => p.status === 'approved');
    const itemsHtml = approved
      .map((p) => {
        const vs = versions.listByProject(p.id);
        const latest = vs[vs.length - 1];
        const url = latest ? playUrlFor(p.id, latest.number) : '#';
        return `<li><a href="${url}" target="_blank" rel="noreferrer">${p.name}</a> (v${latest?.number ?? 1})</li>`;
      })
      .join('');
    reply.type('text/html; charset=utf-8');
    return reply.send(
      `<!doctype html><html><head><meta charset="utf-8"><title>Parivestra Game Portal</title></head><body style="font-family:sans-serif;max-width:720px;margin:2rem auto;padding:0 1rem"><h1>Parivestra Game Portal</h1><ul>${itemsHtml || '<li>No approved games yet.</li>'}</ul></body></html>`,
    );
  });

  app.post('/api/events', { bodyLimit: 64 * 1024 }, async (req, reply) => {
    eventsLimiter.check(req.ip);
    const parsed = eventsBatchSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid events batch', parsed.error.issues);
    }
    const result = pipelineRepo.insertEventsBatch(parsed.data.events);
    return reply.status(202).send(result);
  });

  app.get('/api/projects/:id/stats', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    assertProjectOwnership(projects, id, user);
    const query = req.query as { includePreview?: string };
    const includePreview = query.includePreview === 'true';
    return pipelineRepo.getProjectStats(id, includePreview);
  });

  app.get('/api/analytics/insights', async (req) => {
    const { user } = requireAuthUser(req);
    const all = projects.listByOwner(user.id).slice(0, 50);
    const summaries = all.map((p) => {
      const stats = pipelineRepo.getProjectStats(p.id, false);
      return {
        projectId: p.id,
        name: p.name,
        status: p.status,
        plays: stats.plays,
        completionRate: stats.completionRate,
        replayRate: stats.replayRate,
        liveScore: stats.liveScore,
        decision: stats.decision,
      };
    });
    const scaleCandidates = summaries.filter((s) => s.decision === 'scale');
    return {
      totalProjects: all.length,
      scaleCandidates,
      summaries,
    };
  });

  app.get('/api/projects/:id/assets', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    assertProjectOwnership(projects, id, user);
    return { assets: pipelineRepo.listAssetsByProject(id) };
  });

  app.get('/api/projects/:id/readiness', async (req) => {
    const { user } = requireAuthUser(req);
    const { id } = req.params as { id: string };
    assertProjectOwnership(projects, id, user);
    const allVersions = versions.listByProject(id);
    const latest = allVersions[allVersions.length - 1];
    if (!latest) {
      throw new AppError(404, 'VERSION_NOT_FOUND', 'No version found');
    }
    const build = builds.getLatestByVersionId(latest.id);
    const qa = build ? pipelineRepo.getLatestQaByBuildId(build.id) : null;
    const spec = JSON.parse(latest.specJson) as GdlSpec;
    return checkPublishReadiness(spec, build?.sizeBytes ?? 0, qa?.passed ?? false);
  });
}

