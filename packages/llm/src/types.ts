export type LLMTask =
  | 'plan'
  | 'content'
  | 'theme'
  | 'audio_animation'
  | 'translate'
  | 'revise'
  | 'distribution'
  | 'review';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMChatRequest {
  task: LLMTask;
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
}

export interface LLMChatResponse {
  content: string;
  model: string;
  provider: string;
  latencyMs: number;
}

export interface LLMProvider {
  readonly id: string;
  readonly model: string;
  chat(request: LLMChatRequest): Promise<LLMChatResponse>;
  listModels(): Promise<string[]>;
}

export interface AgentRunRecord {
  jobId?: string;
  task: LLMTask;
  provider: string;
  model: string;
  latencyMs: number;
  ok: boolean;
  error?: string;
  promptChars: number;
  responseChars: number;
}

export type AgentRunRecorder = (record: AgentRunRecord) => void | Promise<void>;

export interface JsonValidationSuccess<T> {
  ok: true;
  data: T;
}

export interface JsonValidationFailure {
  ok: false;
  issues: string[];
}

export type JsonValidator<T> = (value: unknown) => JsonValidationSuccess<T> | JsonValidationFailure;

