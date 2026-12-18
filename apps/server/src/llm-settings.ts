import fs from 'node:fs';
import path from 'node:path';
import { MockProvider, OpenAICompatibleProvider } from '@ai-game-factory/llm';
import { z } from 'zod';
import type { AppConfig } from './config.js';

const persistedLlmSchema = z.object({
  provider: z.enum(['openai', 'mock']),
  main: z.object({
    url: z.string().url().optional(),
    model: z.string().min(1),
    key: z.string(),
  }),
  review: z.object({
    url: z.string().url().optional(),
    model: z.string().min(1),
    key: z.string(),
  }),
});

export type PersistedLlmConfig = z.infer<typeof persistedLlmSchema>;

export function llmConfigFilePath(dataDir: string): string {
  return path.join(dataDir, 'llm-config.json');
}

export function hasPersistedLlmConfig(dataDir: string): boolean {
  return fs.existsSync(llmConfigFilePath(dataDir));
}

export function loadPersistedLlmConfig(dataDir: string): PersistedLlmConfig | null {
  const filePath = llmConfigFilePath(dataDir);
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
    const parsed = persistedLlmSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function savePersistedLlmConfig(dataDir: string, llm: AppConfig['llm']): void {
  fs.mkdirSync(dataDir, { recursive: true });
  const filePath = llmConfigFilePath(dataDir);
  const payload: PersistedLlmConfig = {
    provider: llm.provider,
    main: {
      ...(llm.main.url ? { url: llm.main.url } : {}),
      model: llm.main.model,
      key: llm.main.key,
    },
    review: {
      ...(llm.review.url ? { url: llm.review.url } : {}),
      model: llm.review.model,
      key: llm.review.key,
    },
  };
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
  });
}

export function clearPersistedLlmConfig(dataDir: string): void {
  const filePath = llmConfigFilePath(dataDir);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export function applyPersistedLlmOverlay(config: AppConfig): AppConfig {
  const persisted = loadPersistedLlmConfig(config.dataDir);
  const cloned: AppConfig = {
    ...config,
    llm: {
      ...config.llm,
      main: { ...config.llm.main },
      review: { ...config.llm.review },
    },
  };
  if (persisted) {
    cloned.llm.provider = persisted.provider;
    cloned.llm.main = { ...persisted.main };
    cloned.llm.review = { ...persisted.review };
  }
  return cloned;
}

export async function testLlmCandidate(input: {
  provider: 'openai' | 'mock';
  baseUrl?: string;
  model: string;
  apiKey: string;
  timeoutMs?: number;
}): Promise<{
  reachable: boolean;
  availableModels: string[];
  error: string | null;
  latencyMs: number;
}> {
  const started = Date.now();
  if (input.provider === 'mock') {
    const mock = new MockProvider({ model: input.model || 'mock-model' });
    const models = await mock.listModels();
    return {
      reachable: true,
      availableModels: models,
      error: null,
      latencyMs: Date.now() - started,
    };
  }

  if (!input.baseUrl) {
    return {
      reachable: false,
      availableModels: [],
      error: 'Base URL is required for OpenAI-compatible endpoints (e.g. http://localhost:8888/v1).',
      latencyMs: Date.now() - started,
    };
  }

  const client = new OpenAICompatibleProvider({
    id: 'openai-test',
    baseUrl: input.baseUrl,
    model: input.model || 'local-model',
    apiKey: input.apiKey,
    timeoutMs: Math.min(input.timeoutMs ?? 8000, 15_000),
  });

  try {
    const models = await client.listModels();
    return {
      reachable: true,
      availableModels: models,
      error: null,
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    return {
      reachable: false,
      availableModels: [],
      error: err instanceof Error ? err.message : String(err),
      latencyMs: Date.now() - started,
    };
  }
}
