import { EventEmitter } from 'node:events';
import path from 'node:path';
import {
  JobCancelledError,
  PromptRejectedError,
  runGenerationPipeline,
  runRevisePipeline,
  type GenerationOptions,
  type PipelineCallbacks,
} from '@ai-game-factory/agents';
import { CompilerBudgetError, CompilerValidationError } from '@ai-game-factory/compiler';
import type { GdlSpec } from '@ai-game-factory/gdl';
import {
  LLMError,
  LLMRouter,
  MockProvider,
  OpenAICompatibleProvider,
  type LLMProvider,
} from '@ai-game-factory/llm';
import type { AppConfig } from './config.js';
import type { SqliteBuildRepository } from './repositories/sqlite-build-repository.js';
import type { SqlitePipelineRepository } from './repositories/sqlite-pipeline-repository.js';
import type { SqliteProjectRepository } from './repositories/sqlite-project-repository.js';
import type { SqliteVersionRepository } from './repositories/sqlite-version-repository.js';

export interface JobEventPayload {
  type: 'step' | 'job';
  jobId: string;
  status: string;
  step?: unknown;
  error?: string | null;
}

type JobTaskSpec =
  | {
      kind: 'generate';
      projectId: string;
      prompt?: string;
      templateId?: string;
      options?: GenerationOptions;
    }
  | {
      kind: 'revise';
      projectId: string;
      baseSpec: GdlSpec;
      parentVersionId: string;
      instruction: string;
    };

export function createRouterFromConfig(
  config: AppConfig,
  pipelineRepo: SqlitePipelineRepository,
): LLMRouter {
  if (config.llm.provider !== 'mock' && !config.llm.main.url) {
    throw new LLMError(
      'LLM_NOT_CONFIGURED',
      'LLM_PROVIDER is set to openai but LLM_MAIN_URL is missing. Configure LLM_MAIN_URL or explicitly set LLM_PROVIDER=mock.',
    );
  }
  const main: LLMProvider =
    config.llm.provider === 'mock'
      ? new MockProvider({ model: config.llm.main.model })
      : new OpenAICompatibleProvider({
          id: 'openai-main',
          baseUrl: config.llm.main.url!,
          model: config.llm.main.model,
          apiKey: config.llm.main.key,
          timeoutMs: config.llm.timeoutMs,
        });

  const hasSeparateReview =
    config.llm.provider === 'openai' &&
    Boolean(config.llm.review.url) &&
    (config.llm.review.url !== config.llm.main.url ||
      config.llm.review.model !== config.llm.main.model);

  const review: LLMProvider = hasSeparateReview
    ? new OpenAICompatibleProvider({
        id: 'openai-review',
        baseUrl: config.llm.review.url!,
        model: config.llm.review.model,
        apiKey: config.llm.review.key,
        timeoutMs: config.llm.timeoutMs,
      })
    : main;

  return new LLMRouter({
    main,
    review,
    reviewerIndependent: hasSeparateReview,
    concurrency: config.llm.concurrency,
    onRunRecorded: (record) => {
      pipelineRepo.recordAgentRun(record);
    },
  });
}

export class JobRunner {
  public readonly emitter = new EventEmitter();
  private readonly cancelled = new Set<string>();
  private readonly taskSpecs = new Map<string, JobTaskSpec>();
  private readonly queue: string[] = [];
  private active = 0;

  constructor(
    private readonly config: AppConfig,
    private readonly projects: SqliteProjectRepository,
    private readonly versions: SqliteVersionRepository,
    private readonly builds: SqliteBuildRepository,
    private readonly pipelineRepo: SqlitePipelineRepository,
    public router: LLMRouter,
  ) {
    this.pipelineRepo.markInterruptedJobs();
  }

  updateRouter(nextRouter: LLMRouter): void {
    this.router = nextRouter;
  }

  enqueueGenerate(input: {
    projectId: string;
    prompt?: string;
    templateId?: string;
    options?: GenerationOptions;
  }): string {
    const job = this.pipelineRepo.createJob(input.projectId, 'generate');
    this.taskSpecs.set(job.id, { kind: 'generate', ...input });
    this.queue.push(job.id);
    this.drain();
    return job.id;
  }

  enqueueRevise(input: {
    projectId: string;
    baseSpec: GdlSpec;
    parentVersionId: string;
    instruction: string;
  }): string {
    const job = this.pipelineRepo.createJob(input.projectId, 'revise');
    this.taskSpecs.set(job.id, { kind: 'revise', ...input });
    this.queue.push(job.id);
    this.drain();
    return job.id;
  }

  cancel(jobId: string): boolean {
    const job = this.pipelineRepo.getJob(jobId);
    if (!job || job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
      return false;
    }
    this.cancelled.add(jobId);
    if (job.status === 'queued') {
      this.pipelineRepo.updateJobStatus(jobId, 'cancelled', 'Cancelled by user');
      this.emitEvent({ type: 'job', jobId, status: 'cancelled', error: 'Cancelled by user' });
    }
    return true;
  }

  retry(jobId: string): string | null {
    const oldJob = this.pipelineRepo.getJob(jobId);
    if (!oldJob) return null;
    const spec = this.taskSpecs.get(jobId);
    if (spec) {
      if (spec.kind === 'generate') return this.enqueueGenerate(spec);
      return this.enqueueRevise(spec);
    }
    const proj = this.projects.getById(oldJob.projectId);
    if (!proj) return null;
    return this.enqueueGenerate({ projectId: proj.id, prompt: proj.prompt });
  }

  private emitEvent(payload: JobEventPayload): void {
    this.emitter.emit(`job:${payload.jobId}`, payload);
  }

  private drain(): void {
    while (this.active < this.config.llm.concurrency && this.queue.length > 0) {
      const jobId = this.queue.shift()!;
      if (this.cancelled.has(jobId)) {
        continue;
      }
      this.active += 1;
      void this.executeJob(jobId).finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }

  private async executeJob(jobId: string): Promise<void> {
    const spec = this.taskSpecs.get(jobId);
    if (!spec) return;

    this.pipelineRepo.updateJobStatus(jobId, 'running', null);
    this.emitEvent({ type: 'job', jobId, status: 'running' });

    let currentStepName: string | null = null;
    let currentStepAttempts = 1;
    let stepAlreadyFailed = false;

    const buildsDir = path.join(this.config.dataDir, 'builds');
    const callbacks: PipelineCallbacks = {
      onStepStart: (name, attempts = 1) => {
        currentStepName = name;
        currentStepAttempts = attempts;
        stepAlreadyFailed = false;
        const step = this.pipelineRepo.upsertJobStep(jobId, name, 'running', attempts);
        this.emitEvent({ type: 'step', jobId, status: 'running', step });
      },
      onStepComplete: (name, attempts, detail) => {
        currentStepName = name;
        currentStepAttempts = attempts;
        const step = this.pipelineRepo.upsertJobStep(jobId, name, 'completed', attempts, detail);
        this.emitEvent({ type: 'step', jobId, status: 'completed', step });
      },
      onStepWarn: (name, attempts, detail) => {
        const step = this.pipelineRepo.upsertJobStep(jobId, name, 'warn', attempts, detail);
        this.emitEvent({ type: 'step', jobId, status: 'warn', step });
      },
      onStepSkip: (name, reason) => {
        const step = this.pipelineRepo.upsertJobStep(jobId, name, 'skipped', 1, {
          skipped: true,
          reason,
        });
        this.emitEvent({ type: 'step', jobId, status: 'skipped', step });
      },
      onStepFail: (name, attempts, detail) => {
        currentStepName = name;
        currentStepAttempts = attempts;
        stepAlreadyFailed = true;
        const step = this.pipelineRepo.upsertJobStep(jobId, name, 'failed', attempts, detail);
        this.emitEvent({ type: 'step', jobId, status: 'failed', step });
      },
      isCancelled: () => this.cancelled.has(jobId),
      saveVersion: ({ spec: vSpec, parentVersionId, source, listingJson }) => {
        const v = this.versions.create({
          projectId: spec.projectId,
          specJson: JSON.stringify(vSpec),
          parentVersionId,
          source,
          listingJson,
        });
        return { id: v.id, number: v.number };
      },
      saveBuild: (b) => {
        const saved = this.builds.create(b);
        return { id: saved.id };
      },
      saveQaReport: ({ buildId, passed, report }) => {
        this.pipelineRepo.saveQaReport(buildId, passed, report);
      },
      saveReview: (r) => {
        this.pipelineRepo.saveReview(r);
      },
      saveAssets: (versionId, assets) => {
        this.pipelineRepo.saveAssets(spec.projectId, versionId, assets);
      },
      updateProject: (patch) => {
        this.pipelineRepo.updateProject(spec.projectId, patch);
      },
    };

    try {
      if (spec.kind === 'generate') {
        await runGenerationPipeline({
          jobId,
          projectId: spec.projectId,
          prompt: spec.prompt,
          templateId: spec.templateId,
          options: spec.options,
          router: this.router,
          buildsDir,
          publicBaseUrl: this.config.publicBaseUrl,
          qaBrowser: this.config.qaBrowser === 'on',
          callbacks,
        });
      } else {
        await runRevisePipeline({
          jobId,
          projectId: spec.projectId,
          baseSpec: spec.baseSpec,
          parentVersionId: spec.parentVersionId,
          instruction: spec.instruction,
          router: this.router,
          buildsDir,
          publicBaseUrl: this.config.publicBaseUrl,
          qaBrowser: this.config.qaBrowser === 'on',
          callbacks,
        });
      }

      this.pipelineRepo.updateJobStatus(jobId, 'completed', null);
      this.emitEvent({ type: 'job', jobId, status: 'completed' });
    } catch (err) {
      if (err instanceof JobCancelledError) {
        if (currentStepName && !stepAlreadyFailed) {
          const step = this.pipelineRepo.upsertJobStep(jobId, currentStepName, 'failed', currentStepAttempts, {
            error: 'Cancelled by user',
            category: 'JOB_CANCELLED',
          });
          this.emitEvent({ type: 'step', jobId, status: 'failed', step });
        }
        this.pipelineRepo.updateJobStatus(jobId, 'cancelled', 'Cancelled by user');
        this.emitEvent({ type: 'job', jobId, status: 'cancelled', error: 'Cancelled by user' });
      } else {
        const message = err instanceof Error ? err.message : String(err);
        const category =
          err instanceof LLMError
            ? err.code
            : err instanceof PromptRejectedError
              ? err.code
              : err instanceof CompilerValidationError
                ? 'VALIDATION_ERROR'
                : err instanceof CompilerBudgetError
                  ? 'COMPILATION_ERROR'
                  : 'PIPELINE_ERROR';

        if (currentStepName && !stepAlreadyFailed) {
          const step = this.pipelineRepo.upsertJobStep(jobId, currentStepName, 'failed', currentStepAttempts, {
            error: message,
            category,
          });
          this.emitEvent({ type: 'step', jobId, status: 'failed', step });
        }

        const formattedError = currentStepName ? `[${category} @ ${currentStepName}] ${message}` : `[${category}] ${message}`;
        this.pipelineRepo.updateJobStatus(jobId, 'failed', formattedError);
        this.pipelineRepo.updateProject(spec.projectId, { status: 'failed' });
        this.emitEvent({ type: 'job', jobId, status: 'failed', error: formattedError });
      }
    }
  }
}

