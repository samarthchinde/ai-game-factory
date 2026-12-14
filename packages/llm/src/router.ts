import { parseAndRepairJson } from './json-extract.js';
import { Semaphore } from './semaphore.js';
import type {
  AgentRunRecorder,
  ChatMessage,
  JsonValidator,
  LLMProvider,
  LLMTask,
} from './types.js';

export interface LLMRouterConfig {
  main: LLMProvider;
  review?: LLMProvider;
  reviewerIndependent?: boolean;
  concurrency?: number;
  onRunRecorded?: AgentRunRecorder;
}

export interface CallJSONOptions<T> {
  task: LLMTask;
  system: string;
  user: string;
  validate: JsonValidator<T>;
  maxRetries?: number;
  maxTokens?: number;
  temperature?: number;
  jobId?: string;
}

export interface CallJSONResult<T> {
  data: T;
  attempts: number;
  provider: string;
  model: string;
  latencyMs: number;
  reviewerIndependent: boolean;
}

export class LLMRouter {
  public readonly main: LLMProvider;
  public readonly review: LLMProvider;
  public readonly reviewerIndependent: boolean;
  private readonly semaphore: Semaphore;
  private readonly onRunRecorded?: AgentRunRecorder;

  constructor(config: LLMRouterConfig) {
    this.main = config.main;
    this.review = config.review ?? config.main;
    this.reviewerIndependent =
      config.reviewerIndependent ?? Boolean(config.review && config.review !== config.main);
    this.semaphore = new Semaphore(config.concurrency ?? 1);
    this.onRunRecorded = config.onRunRecorded;
  }

  providerForTask(task: LLMTask): LLMProvider {
    return task === 'review' ? this.review : this.main;
  }

  async callJSON<T>(options: CallJSONOptions<T>): Promise<CallJSONResult<T>> {
    const maxRetries = options.maxRetries ?? 3;
    const provider = this.providerForTask(options.task);
    const messages: ChatMessage[] = [
      { role: 'system', content: options.system },
      { role: 'user', content: options.user },
    ];

    let totalLatency = 0;
    let lastError = 'Unknown validation failure';

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      const promptChars = messages.reduce((sum, m) => sum + m.content.length, 0);
      const temp = attempt === 1 ? (options.temperature ?? 0.4) : 0.1;

      const response = await this.semaphore.run(() =>
        provider.chat({
          task: options.task,
          messages,
          temperature: temp,
          maxTokens: options.maxTokens ?? 1500,
        }),
      );

      totalLatency += response.latencyMs;

      try {
        const parsed = parseAndRepairJson(response.content);
        const validation = options.validate(parsed);

        if (validation.ok) {
          await this.onRunRecorded?.({
            jobId: options.jobId,
            task: options.task,
            provider: response.provider,
            model: response.model,
            latencyMs: response.latencyMs,
            ok: true,
            promptChars,
            responseChars: response.content.length,
          });

          return {
            data: validation.data,
            attempts: attempt,
            provider: response.provider,
            model: response.model,
            latencyMs: totalLatency,
            reviewerIndependent: options.task === 'review' ? this.reviewerIndependent : true,
          };
        }

        lastError = validation.issues.join('; ');
        await this.onRunRecorded?.({
          jobId: options.jobId,
          task: options.task,
          provider: response.provider,
          model: response.model,
          latencyMs: response.latencyMs,
          ok: false,
          error: lastError,
          promptChars,
          responseChars: response.content.length,
        });

        messages.push({ role: 'assistant', content: response.content });
        messages.push({
          role: 'user',
          content: `Your JSON failed validation with these issues:\n- ${validation.issues.join('\n- ')}\nFix these problems and return ONLY the corrected JSON.`,
        });
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        await this.onRunRecorded?.({
          jobId: options.jobId,
          task: options.task,
          provider: response.provider,
          model: response.model,
          latencyMs: response.latencyMs,
          ok: false,
          error: lastError,
          promptChars,
          responseChars: response.content.length,
        });

        messages.push({ role: 'assistant', content: response.content });
        messages.push({
          role: 'user',
          content: `Your output was not valid JSON (${lastError}). Return ONLY valid JSON matching the requested schema.`,
        });
      }
    }

    throw new Error(
      `callJSON(${options.task}) failed after ${maxRetries} attempt(s): ${lastError}`,
    );
  }
}

