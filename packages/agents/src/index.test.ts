import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getTemplateById } from '@ai-game-factory/gdl';
import { LLMRouter, MockProvider } from '@ai-game-factory/llm';
import { afterEach, describe, expect, it } from 'vitest';
import {
  extractFallbackTitle,
  PromptRejectedError,
  runGenerationPipeline,
  runRevisePipeline,
  type PipelineCallbacks,
} from './index.js';

describe('@ai-game-factory/agents', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  function makeTempDir(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-agents-'));
    tempDirs.push(dir);
    return dir;
  }

  function createMemoryCallbacks() {
    const steps: Array<{ name: string; status: string; attempts: number }> = [];
    const versions: Array<{ id: string; number: number; parentVersionId?: string | null; spec: { theme: { artStyle: string } } }> = [];
    const builds: Array<{ id: string; versionId: string }> = [];
    const qaReports: Array<{ buildId: string; passed: boolean }> = [];
    const reviews: Array<{ versionId: string; decision: string }> = [];
    let projectStatus = 'draft';
    let projectName = '';

    const callbacks: PipelineCallbacks = {
      onStepStart: (name, attempts = 1) => {
        steps.push({ name, status: 'running', attempts });
      },
      onStepComplete: (name, attempts) => {
        steps.push({ name, status: 'completed', attempts });
      },
      onStepWarn: (name, attempts) => {
        steps.push({ name, status: 'warn', attempts });
      },
      onStepFail: (name, attempts) => {
        steps.push({ name, status: 'failed', attempts });
      },
      isCancelled: () => false,
      saveVersion: (input) => {
        const number = versions.length + 1;
        const id = `v-${number}`;
        versions.push({ id, number, parentVersionId: input.parentVersionId ?? null, spec: input.spec });
        return { id, number };
      },
      saveBuild: (input) => {
        const id = `b-${builds.length + 1}`;
        builds.push({ id, versionId: input.versionId });
        return { id };
      },
      saveQaReport: (input) => {
        qaReports.push({ buildId: input.buildId, passed: input.passed });
      },
      saveReview: (input) => {
        reviews.push({ versionId: input.versionId, decision: input.decision });
      },
      updateProject: (input) => {
        if (input.name) projectName = input.name;
        if (input.status) projectStatus = input.status;
      },
    };

    return {
      callbacks,
      steps,
      versions,
      builds,
      qaReports,
      reviews,
      getProjectStatus: () => projectStatus,
      getProjectName: () => projectName,
    };
  }

  it('completes all 12 steps with MockProvider and reaches ready_for_review', async () => {
    const buildsDir = makeTempDir();
    const router = new LLMRouter({ main: new MockProvider() });
    const mem = createMemoryCallbacks();

    const result = await runGenerationPipeline({
      jobId: 'job-1',
      projectId: 'proj-1',
      prompt: 'A two-minute quiz about Indian cities',
      router,
      buildsDir,
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: mem.callbacks,
    });

    expect(result.versionNumber).toBe(1);
    expect(mem.getProjectStatus()).toBe('ready_for_review');
    expect(mem.getProjectName()).toBe('Indian Cities Challenge');
    expect(mem.qaReports[0]?.passed).toBe(true);
    expect(mem.reviews).toHaveLength(1);

    const completedSteps = mem.steps.filter((s) => s.status === 'completed').map((s) => s.name);
    expect(completedSteps).toEqual([
      'moderate_prompt',
      'director',
      'content',
      'theme',
      'translate',
      'assemble',
      'save_version',
      'compile',
      'qa_gates',
      'review',
      'distribution_copy',
      'done',
    ]);
  });

  it('retries on invalid first LLM output (MOCK_FAIL_FIRST_N)', async () => {
    const buildsDir = makeTempDir();
    const router = new LLMRouter({ main: new MockProvider({ failFirstN: 1 }) });
    const mem = createMemoryCallbacks();

    const res = await runGenerationPipeline({
      jobId: 'job-retry',
      projectId: 'proj-retry',
      prompt: 'Quick quiz about space',
      router,
      buildsDir,
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: mem.callbacks,
    });

    expect(res.versionNumber).toBe(1);
    const directorCompleted = mem.steps.find((s) => s.name === 'director' && s.status === 'completed');
    expect(directorCompleted?.attempts).toBe(2);
  });

  it('rejects unsafe prompt with PromptRejectedError', async () => {
    const buildsDir = makeTempDir();
    const router = new LLMRouter({ main: new MockProvider() });
    const mem = createMemoryCallbacks();

    await expect(
      runGenerationPipeline({
        jobId: 'job-bad',
        projectId: 'proj-bad',
        prompt: 'Make a game with explicit sex content',
        router,
        buildsDir,
        publicBaseUrl: 'http://localhost:8787',
        qaBrowser: false,
        callbacks: mem.callbacks,
      }),
    ).rejects.toThrow(PromptRejectedError);
  });

  it('revises an existing spec into v2 with parentVersionId', async () => {
    const buildsDir = makeTempDir();
    const router = new LLMRouter({ main: new MockProvider() });
    const mem = createMemoryCallbacks();
    const tpl = getTemplateById('quiz')!;

    const res = await runRevisePipeline({
      jobId: 'job-rev',
      projectId: 'proj-rev',
      baseSpec: tpl.spec,
      parentVersionId: 'v-1',
      instruction: 'Make it arcade style with higher points',
      router,
      buildsDir,
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: mem.callbacks,
    });

    expect(res.versionNumber).toBe(1);
    expect(mem.versions[0]?.parentVersionId).toBe('v-1');
    expect(mem.qaReports[0]?.passed).toBe(true);
  });

  it('extracts concise game titles from long user prompts', () => {
    const title = extractFallbackTitle(
      'Create a colourful 2D space quiz game where students answer questions about planets. Include a scoring system.',
    );
    expect(title).toBe('Space Quiz Game');
    expect(title.length).toBeLessThanOrEqual(48);
  });

  it('infers distinct artStyle when auto/omitted and preserves explicit user artStyle', async () => {
    const router = new LLMRouter({ main: new MockProvider() });

    const neonMem = createMemoryCallbacks();
    await runGenerationPipeline({
      jobId: 'job-auto-neon',
      projectId: 'proj-auto-neon',
      prompt: 'Create a neon cyberpunk runner in a futuristic city',
      options: { artStyle: 'auto' },
      router,
      buildsDir: makeTempDir(),
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: neonMem.callbacks,
    });
    expect(neonMem.versions[0]?.spec.theme.artStyle).toBe('futuristic');

    const jungleMem = createMemoryCallbacks();
    await runGenerationPipeline({
      jobId: 'job-auto-jungle',
      projectId: 'proj-auto-jungle',
      prompt: 'Create a fantasy jungle adventure with crystals and temples',
      router,
      buildsDir: makeTempDir(),
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: jungleMem.callbacks,
    });
    expect(jungleMem.versions[0]?.spec.theme.artStyle).toBe('fantasy');

    const explicitMem = createMemoryCallbacks();
    await runGenerationPipeline({
      jobId: 'job-explicit',
      projectId: 'proj-explicit',
      prompt: 'Create a neon cyberpunk runner in a futuristic city',
      options: { artStyle: 'cartoon' },
      router,
      buildsDir: makeTempDir(),
      publicBaseUrl: 'http://localhost:8787',
      qaBrowser: false,
      callbacks: explicitMem.callbacks,
    });
    expect(explicitMem.versions[0]?.spec.theme.artStyle).toBe('cartoon');
  });
});
