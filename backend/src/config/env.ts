import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

let envFileLoaded = false;
function loadDotEnvIfPresent(): void {
  if (envFileLoaded) return;
  envFileLoaded = true;
  if (process.env.NODE_ENV === 'test') return;
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(currentDir, '../../../.env'),
  ];
  for (const path of candidates) {
    if (existsSync(path) && typeof process.loadEnvFile === 'function') {
      process.loadEnvFile(path);
      break;
    }
  }
}

const booleanFromEnv = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((val) => val === 'true' || val === '1');

const optionalNonEmpty = z
  .string()
  .optional()
  .transform((val) => {
    const trimmed = val?.trim();
    return trimmed ? trimmed : undefined;
  });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  INSTANCE_ID: z.string().min(1).default('api-1'),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),
  DATABASE_URL: optionalNonEmpty,
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters').default('dev-only-insecure-secret-change-in-production'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_EMAIL: optionalNonEmpty,
  ADMIN_PASSWORD: optionalNonEmpty,
  ADMIN_NAME: z.string().min(1).default('Match Admin'),
  REDIS_URL: optionalNonEmpty,
  BALL_INTERVAL_MS: z.coerce.number().int().min(500).max(10000).default(2500),
  DEMO_MAX_OVERS: z.coerce.number().int().min(1).max(20).default(5),
  SIMULATOR_ENABLED: z
    .enum(['true', 'false', '1', '0'])
    .default('true')
    .transform((val) => val === 'true' || val === '1'),
  AI_PROVIDER: z.enum(['gemini', 'groq', 'none']).default('gemini'),
  GEMINI_API_KEY: optionalNonEmpty,
  GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
  GROQ_API_KEY: optionalNonEmpty,
  GROQ_MODEL: z.string().min(1).default('openai/gpt-oss-20b'),
  AI_TIMEOUT_MS: z.coerce.number().int().min(500).max(15000).default(2500),
  AI_DAILY_CALL_LIMIT: z.coerce.number().int().min(0).max(100000).default(250),
  VAPID_PUBLIC_KEY: optionalNonEmpty,
  VAPID_PRIVATE_KEY: optionalNonEmpty,
  VAPID_SUBJECT: optionalNonEmpty,
  CRICKET_API_KEY: optionalNonEmpty,
  CRICKET_API_BASE_URL: z.string().url().default('https://api.cricapi.com/v1'),
  CRON_SECRET: optionalNonEmpty,
  TRUST_PROXY: booleanFromEnv,
});

export type AppEnv = z.infer<typeof envSchema> & {
  allowedOriginsList: string[];
};

export function parseEnv(raw?: NodeJS.ProcessEnv): AppEnv {
  if (!raw) {
    loadDotEnvIfPresent();
  }
  const source = raw ?? process.env;
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = result.data;

  if (data.NODE_ENV === 'production') {
    if (!data.DATABASE_URL) {
      throw new Error('Invalid environment configuration: DATABASE_URL is required in production');
    }
    if (
      data.JWT_SECRET.length < 32 ||
      data.JWT_SECRET === 'dev-only-insecure-secret-change-in-production'
    ) {
      throw new Error(
        'Invalid environment configuration: JWT_SECRET must be at least 32 characters in production',
      );
    }
  }

  const allowedOriginsList = data.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  for (const host of [source.VERCEL_URL, source.VERCEL_PROJECT_PRODUCTION_URL]) {
    const trimmed = host?.trim();
    if (!trimmed) continue;
    const origin = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;
    if (!allowedOriginsList.includes(origin)) {
      allowedOriginsList.push(origin);
    }
  }

  const trustProxy = data.TRUST_PROXY || source.VERCEL === '1';

  return {
    ...data,
    TRUST_PROXY: trustProxy,
    allowedOriginsList,
  };
}
