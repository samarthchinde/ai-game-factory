import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { GdlSpec, Prototype3DSpec } from '@ai-game-factory/gdl';
import { LLMRouter, MockProvider } from '@ai-game-factory/llm';
import { afterEach, describe, expect, it } from 'vitest';
import { runGenerationPipeline } from './pipeline.js';

describe('Generation Uniqueness & Honest Pipeline Execution', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  });

  it('generates 5 genuinely distinct 2D and 3D games and reports skipped stages honestly', async () => {
    const cases = [
      {
        prompt: '3D Open-World Survival: Explore a mysterious island, collect resources and survive hostile creatures.',
        expectedGameType: '3d-prototype',
        expectedMechanic: 'prototype3d',
        expectedMode: 'survival',
        expectedBiome: 'cartoon_island',
      },
      {
        prompt: '2D Platformer: A robot explores a futuristic city, jumps across obstacles and fights enemies.',
        expectedGameType: '2d',
        expectedMechanic: 'platformer',
      },
      {
        prompt: '3D Racing: Build a competitive racing game with multiple tracks, opponents and drifting.',
        expectedGameType: '3d-prototype',
        expectedMechanic: 'prototype3d',
        expectedMode: 'racing3d',
        expectedBiome: 'race_circuit',
      },
      {
        prompt: '2D Tower Defense: Defend a kingdom from waves of monsters using strategically placed towers.',
        expectedGameType: '2d',
        expectedMechanic: 'tower-defense',
      },
      {
        prompt: '3D Space Exploration: Pilot a spaceship, explore planets and complete missions.',
        expectedGameType: '3d-prototype',
        expectedMechanic: 'prototype3d',
        expectedMode: 'space',
        expectedBiome: 'deep_space',
      },
    ];

    const seenIds = new Set<string>();
    const seenSignatures = new Set<string>();

    for (let i = 0; i < cases.length; i++) {
      const c = cases[i]!;
      const buildsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gf-uniq-'));
      tempDirs.push(buildsDir);
      const router = new LLMRouter({ main: new MockProvider() });
      const steps: Array<{ name: string; status: string }> = [];
      let savedSpec: GdlSpec | null = null;

      await runGenerationPipeline({
        jobId: `job-${i}`,
        projectId: `proj-${i}`,
        prompt: c.prompt,
        options: { gameType: 'auto', mechanic: 'auto' },
        router,
        buildsDir,
        publicBaseUrl: 'http://localhost:8787',
        qaBrowser: false,
        callbacks: {
          onStepStart: (name) => steps.push({ name, status: 'running' }),
          onStepComplete: (name) => steps.push({ name, status: 'completed' }),
          onStepWarn: (name) => steps.push({ name, status: 'warn' }),
          onStepSkip: (name) => steps.push({ name, status: 'skipped' }),
          onStepFail: (name) => steps.push({ name, status: 'failed' }),
          isCancelled: () => false,
          saveVersion: ({ spec }) => {
            savedSpec = spec;
            return { id: `ver-${i}`, number: 1 };
          },
          saveBuild: () => ({ id: `bld-${i}` }),
          saveQaReport: () => undefined,
          saveReview: () => undefined,
          updateProject: () => undefined,
        },
      });

      expect(savedSpec).not.toBeNull();
      const spec = savedSpec!;
      expect(spec.gameType).toBe(c.expectedGameType);
      expect(spec.mechanic.type).toBe(c.expectedMechanic);

      if (c.expectedMode) {
        const p3d = spec as Prototype3DSpec;
        expect(p3d.mechanic.params.mode).toBe(c.expectedMode);
        expect(p3d.mechanic.params.biome).toBe(c.expectedBiome);
      }

      // Single-locale generation must mark translate as skipped, NOT completed
      expect(steps.some((s) => s.name === 'translate' && s.status === 'skipped')).toBe(true);
      expect(steps.some((s) => s.name === 'translate' && s.status === 'completed')).toBe(false);

      seenIds.add(spec.identity.id);
      seenSignatures.add(
        `${spec.gameType}:${spec.mechanic.type}:${c.expectedMode ?? ''}:${c.expectedBiome ?? ''}`,
      );
    }

    expect(seenIds.size).toBe(5);
    expect(seenSignatures.size).toBe(5);
  }, 30_000);
});

