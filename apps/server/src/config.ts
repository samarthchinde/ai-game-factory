import path from 'node:path';
import { resolveDataDir } from '@ai-game-factory/agents';
import { z } from 'zod';

const optionalNonEmptyUrl = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined))
  .pipe(z.string().url().optional());

const optionalTrimmed = z
  .string()
  .optional()
  .transform((v) => (v && v.trim().length > 0 ? v.trim() : undefined));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    PORT: z.coerce.number().int().min(1).max(65535).default(8787),
    GAMES_PORT: z.coerce.number().int().min(1).max(65535).default(8788),
    HOST: z.string().min(1).default('0.0.0.0'),
    DATA_DIR: z.string().min(1).default('./data'),
    PUBLIC_BASE_URL: z.string().url().default('http://localhost:8787'),
    WEB_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    STATIC_WEB_DIR: optionalTrimmed,
    LLM_PROVIDER: z.enum(['openai', 'mock']).default('mock'),
    LLM_MAIN_URL: optionalNonEmptyUrl,
    LLM_MAIN_MODEL: z.string().default('qwen3.5:4b'),
    LLM_MAIN_KEY: z.string().default(''),
    LLM_REVIEW_URL: optionalNonEmptyUrl,
    LLM_REVIEW_MODEL: optionalTrimmed,
    LLM_REVIEW_KEY: optionalTrimmed,
    LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600_000).default(120_000),
    LLM_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(1),
    QA_BROWSER: z.enum(['on', 'off']).optional(),
    SESSION_SECRET: optionalTrimmed,
    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(24 * 30).default(24 * 7),
    COOKIE_SECURE: z.enum(['auto', 'true', 'false']).default('auto'),
    ADMIN_USERNAME: optionalTrimmed,
    ADMIN_EMAIL: optionalTrimmed,
    ADMIN_PASSWORD: optionalTrimmed,
  })
  .superRefine((data, ctx) => {
    if (data.PORT === data.GAMES_PORT) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['GAMES_PORT'],
        message: 'GAMES_PORT must differ from PORT so games run on a separate origin',
      });
    }
    if (data.LLM_PROVIDER === 'openai' && !data.LLM_MAIN_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['LLM_MAIN_URL'],
        message: 'LLM_MAIN_URL is required when LLM_PROVIDER=openai',
      });
    }
  });

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  port: number;
  gamesPort: number;
  host: string;
  dataDir: string;
  publicBaseUrl: string;
  webOrigin: string;
  staticWebDir?: string;
  llm: {
    provider: 'openai' | 'mock';
    main: {
      url?: string;
      model: string;
      key: string;
    };
    review: {
      url?: string;
      model: string;
      key: string;
    };
    timeoutMs: number;
    concurrency: number;
  };
  qaBrowser: 'on' | 'off';
  auth: {
    sessionSecret?: string;
    sessionTtlHours: number;
    cookieSecure: 'auto' | 'true' | 'false';
    adminUsername?: string;
    adminEmail?: string;
    adminPassword?: string;
  };
}

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const v = parsed.data;
  return {
    nodeEnv: v.NODE_ENV,
    logLevel: v.LOG_LEVEL,
    port: v.PORT,
    gamesPort: v.GAMES_PORT,
    host: v.HOST,
    dataDir: resolveDataDir(v.DATA_DIR),
    publicBaseUrl: v.PUBLIC_BASE_URL,
    webOrigin: v.WEB_ORIGIN,
    staticWebDir: v.STATIC_WEB_DIR ? path.resolve(v.STATIC_WEB_DIR) : undefined,
    llm: {
      provider: v.LLM_PROVIDER,
      main: {
        url: v.LLM_MAIN_URL,
        model: v.LLM_MAIN_MODEL,
        key: v.LLM_MAIN_KEY,
      },
      review: {
        url: v.LLM_REVIEW_URL ?? v.LLM_MAIN_URL,
        model: v.LLM_REVIEW_MODEL ?? v.LLM_MAIN_MODEL,
        key: v.LLM_REVIEW_KEY ?? v.LLM_MAIN_KEY,
      },
      timeoutMs: v.LLM_TIMEOUT_MS,
      concurrency: v.LLM_CONCURRENCY,
    },
    qaBrowser: v.QA_BROWSER ?? (v.NODE_ENV === 'test' ? 'off' : 'on'),
    auth: {
      sessionSecret: v.SESSION_SECRET,
      sessionTtlHours: v.SESSION_TTL_HOURS,
      cookieSecure: v.COOKIE_SECURE,
      adminUsername: v.ADMIN_USERNAME,
      adminEmail: v.ADMIN_EMAIL,
      adminPassword: v.ADMIN_PASSWORD,
    },
  };
}

