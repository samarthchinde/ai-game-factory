export type LLMErrorCode =
  | 'LLM_NOT_CONFIGURED'
  | 'LLM_UNREACHABLE'
  | 'LLM_UNAUTHORIZED'
  | 'LLM_MODEL_NOT_FOUND'
  | 'LLM_TIMEOUT'
  | 'LLM_BAD_RESPONSE';

export class LLMError extends Error {
  constructor(
    public readonly code: LLMErrorCode,
    message: string,
    public readonly hint?: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'LLMError';
  }
}

export class LLMUnreachableError extends LLMError {
  constructor(url: string, causeMessage?: string) {
    super(
      'LLM_UNREACHABLE',
      `LLM endpoint at ${url} is unreachable${causeMessage ? `: ${causeMessage}` : ''}`,
      'Ensure your local LLM server (Unsloth, Ollama, or llama.cpp) is running and LLM_MAIN_URL is correct.',
    );
    this.name = 'LLMUnreachableError';
  }
}

export class LLMUnauthorizedError extends LLMError {
  constructor(url: string) {
    super(
      'LLM_UNAUTHORIZED',
      `LLM endpoint at ${url} rejected the API key (401 Unauthorized)`,
      'Create an API key in Unsloth Settings (or check LLM_MAIN_KEY / LLM_REVIEW_KEY in .env).',
      401,
    );
    this.name = 'LLMUnauthorizedError';
  }
}

export class LLMModelNotFoundError extends LLMError {
  constructor(model: string, url: string) {
    super(
      'LLM_MODEL_NOT_FOUND',
      `Model "${model}" was not found at ${url}`,
      'Run "npm run doctor" to list available model IDs and update LLM_MAIN_MODEL.',
      404,
    );
    this.name = 'LLMModelNotFoundError';
  }
}

export class LLMTimeoutError extends LLMError {
  constructor(timeoutMs: number) {
    super(
      'LLM_TIMEOUT',
      `LLM request timed out after ${timeoutMs} ms`,
      'Increase LLM_TIMEOUT_MS in .env or use a smaller/faster model.',
    );
    this.name = 'LLMTimeoutError';
  }
}

export class LLMBadResponseError extends LLMError {
  constructor(message: string, statusCode?: number) {
    super('LLM_BAD_RESPONSE', message, undefined, statusCode);
    this.name = 'LLMBadResponseError';
  }
}

