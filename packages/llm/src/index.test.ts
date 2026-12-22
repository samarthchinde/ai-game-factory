import { describe, expect, it } from 'vitest';
import {
  buildContentPrompt,
  LLMRouter,
  LLMTimeoutError,
  LLMUnauthorizedError,
  MockProvider,
  OpenAICompatibleProvider,
  parseAndRepairJson,
  type AgentRunRecord,
} from './index.js';

type FakeRouteHandler = (
  url: string,
  init: RequestInit | undefined,
) => Promise<{ status: number; body: unknown }>;

function createFakeFetch(handler: FakeRouteHandler): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input.toString();
    const signal = init?.signal;

    const result = await new Promise<{ status: number; body: unknown }>((resolve, reject) => {
      if (signal?.aborted) {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
        return;
      }

      const onAbort = () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      handler(url, init)
        .then((res) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(res);
        })
        .catch((err) => {
          signal?.removeEventListener('abort', onAbort);
          reject(err);
        });
    });

    return new Response(JSON.stringify(result.body), {
      status: result.status,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

describe('@ai-game-factory/llm', () => {
  it('strips <think> tags, markdown fences, and repairs trailing commas', () => {
    const raw = `<think>Let me reason carefully...</think>
Here is the JSON:
\`\`\`json
{
  "title": "City Quiz",
  "count": 5,
}
\`\`\``;
    const parsed = parseAndRepairJson(raw) as { title: string; count: number };
    expect(parsed).toEqual({ title: 'City Quiz', count: 5 });
  });

  it('handles <think> tags, fenced JSON, and invalid-then-valid retries', async () => {
    let callCount = 0;
    const fetchFn = createFakeFetch(async (url) => {
      if (url.endsWith('/models')) {
        return { status: 200, body: { data: [{ id: 'qwen3.5:4b' }] } };
      }

      callCount += 1;
      const content =
        callCount === 1
          ? '<think>oops</think>```json\n{"wrong": true}\n```'
          : '<think>fixed</think>```json\n{"title": "Fixed Quiz", "mechanic": "quiz",}\n```';
      return {
        status: 200,
        body: {
          model: 'qwen3.5:4b',
          choices: [{ message: { content } }],
        },
      };
    });

    const runs: AgentRunRecord[] = [];
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'http://localhost:11434/v1',
      model: 'qwen3.5:4b',
      apiKey: 'sk-test',
      fetchFn,
    });
    expect(await provider.listModels()).toEqual(['qwen3.5:4b']);

    const router = new LLMRouter({
      main: provider,
      onRunRecorded: (r) => {
        runs.push(r);
      },
    });

    expect(router.reviewerIndependent).toBe(false);

    const res = await router.callJSON({
      task: 'plan',
      system: 'Return JSON',
      user: 'Make a quiz',
      validate: (v) =>
        v && typeof v === 'object' && 'title' in v && 'mechanic' in v
          ? { ok: true, data: v as { title: string; mechanic: string } }
          : { ok: false, issues: ['Missing title or mechanic'] },
    });

    expect(res.attempts).toBe(2);
    expect(res.data).toEqual({ title: 'Fixed Quiz', mechanic: 'quiz' });
    expect(runs).toHaveLength(2);
    expect(runs[0]!.ok).toBe(false);
    expect(runs[1]!.ok).toBe(true);
  });

  it('throws LLMUnauthorizedError on 401 with Unsloth hint and LLMTimeoutError on timeout', async () => {
    const unauthProvider = new OpenAICompatibleProvider({
      baseUrl: 'http://localhost:8000/v1',
      model: 'qwen3.5:4b',
      fetchFn: createFakeFetch(async () => ({ status: 401, body: { error: 'unauthorized' } })),
    });
    await expect(
      unauthProvider.chat({ task: 'plan', messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toThrow(LLMUnauthorizedError);

    const slowProvider = new OpenAICompatibleProvider({
      baseUrl: 'http://localhost:8000/v1',
      model: 'qwen3.5:4b',
      timeoutMs: 50,
      fetchFn: createFakeFetch(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ status: 200, body: {} }), 300);
          }),
      ),
    });
    await expect(
      slowProvider.chat({ task: 'plan', messages: [{ role: 'user', content: 'hi' }] }),
    ).rejects.toThrow(LLMTimeoutError);
  });

  it('exercises MockProvider and MOCK_FAIL_FIRST_N retry flow', async () => {
    const main = new MockProvider({ failFirstN: 1 });
    const review = new MockProvider({ model: 'mock-phi-4-mini' });
    const router = new LLMRouter({ main, review, reviewerIndependent: true });

    expect(router.reviewerIndependent).toBe(true);

    const res = await router.callJSON({
      task: 'plan',
      system: 'Return JSON',
      user: 'Quiz about Indian cities',
      validate: (v) =>
        v && typeof v === 'object' && 'mechanic' in v
          ? { ok: true, data: v as { title: string; mechanic: string } }
          : { ok: false, issues: ['Missing mechanic'] },
    });

    expect(res.attempts).toBe(2);
    expect(res.data.mechanic).toBe('quiz');
  });

  it('builds schema-range content prompts without literal anchoring values', () => {
    const slowPrompt = buildContentPrompt(
      'platformer',
      'Crystal Cave Explorer',
      'Slow-paced exploration platformer in an ancient crystal cave',
      6,
    );
    const fastPrompt = buildContentPrompt(
      'platformer',
      'Jungle Escape Rush',
      'Fast-paced jungle escape platformer with aggressive enemies',
      8,
    );

    // Must not inject hardcoded literal anchoring values
    expect(slowPrompt.user).not.toContain('#38bdf8');
    expect(slowPrompt.user).not.toContain('"gravity":760');
    expect(slowPrompt.user).not.toContain('"jumpForce":390');
    expect(slowPrompt.user).not.toContain('"moveSpeed":220');

    // Must include schema ranges and distinct game ideas
    expect(slowPrompt.user).toContain('number(250..1400)');
    expect(slowPrompt.user).toContain('number(220..700)');
    expect(slowPrompt.user).toContain('number(100..400)');
    expect(slowPrompt.user).toContain('Crystal Cave Explorer');
    expect(fastPrompt.user).toContain('Jungle Escape Rush');
    expect(slowPrompt.user).not.toBe(fastPrompt.user);
  });
});
