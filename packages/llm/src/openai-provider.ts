import {
  LLMBadResponseError,
  LLMModelNotFoundError,
  LLMTimeoutError,
  LLMUnauthorizedError,
  LLMUnreachableError,
} from './errors.js';
import type { LLMChatRequest, LLMChatResponse, LLMProvider } from './types.js';

export interface OpenAICompatibleConfig {
  id?: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export class OpenAICompatibleProvider implements LLMProvider {
  public readonly id: string;
  public readonly model: string;
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: OpenAICompatibleConfig) {
    this.id = config.id ?? 'openai-compatible';
    this.baseUrl = config.baseUrl.replace(/\/+$/, '');
    this.model = config.model;
    this.apiKey = config.apiKey ?? '';
    this.timeoutMs = Math.min(config.timeoutMs ?? 120_000, 120_000);
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (this.apiKey) {
      h.Authorization = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  async chat(request: LLMChatRequest): Promise<LLMChatResponse> {
    const started = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const model = request.model ?? this.model;

    try {
      const res = await this.fetchFn(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: this.headers(),
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: request.messages,
          temperature: request.temperature ?? 0.4,
          max_tokens: request.maxTokens ?? 1500,
        }),
      });

      if (res.status === 401 || res.status === 403) {
        throw new LLMUnauthorizedError(this.baseUrl);
      }
      if (res.status === 404) {
        throw new LLMModelNotFoundError(model, this.baseUrl);
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        if (errText.toLowerCase().includes('model') && errText.toLowerCase().includes('not found')) {
          throw new LLMModelNotFoundError(model, this.baseUrl);
        }
        throw new LLMBadResponseError(
          `LLM returned HTTP ${res.status}: ${errText.slice(0, 300)}`,
          res.status,
        );
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
      };
      const content = json.choices?.[0]?.message?.content;
      if (typeof content !== 'string' || content.trim().length === 0) {
        throw new LLMBadResponseError('LLM response did not contain choices[0].message.content');
      }

      return {
        content,
        model: json.model ?? model,
        provider: this.id,
        latencyMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new LLMTimeoutError(this.timeoutMs);
      }
      if (
        err instanceof LLMUnauthorizedError ||
        err instanceof LLMModelNotFoundError ||
        err instanceof LLMBadResponseError ||
        err instanceof LLMTimeoutError
      ) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new LLMUnreachableError(this.baseUrl, msg);
    } finally {
      clearTimeout(timer);
    }
  }

  async listModels(): Promise<string[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(this.timeoutMs, 10_000));
    try {
      const res = await this.fetchFn(`${this.baseUrl}/models`, {
        method: 'GET',
        headers: this.headers(),
        signal: controller.signal,
      });
      if (res.status === 401 || res.status === 403) {
        throw new LLMUnauthorizedError(this.baseUrl);
      }
      if (!res.ok) {
        throw new LLMBadResponseError(`GET /models returned HTTP ${res.status}`, res.status);
      }
      const json = (await res.json()) as { data?: Array<{ id?: string }> };
      return Array.isArray(json.data)
        ? json.data.map((m) => m.id).filter((id): id is string => typeof id === 'string')
        : [];
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        throw new LLMTimeoutError(this.timeoutMs);
      }
      if (err instanceof LLMUnauthorizedError || err instanceof LLMBadResponseError) {
        throw err;
      }
      throw new LLMUnreachableError(this.baseUrl, err instanceof Error ? err.message : String(err));
    } finally {
      clearTimeout(timer);
    }
  }
}

