import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

/** The env file to read: `.testenv` when NODE_ENV is `test`, `.env` otherwise (lecture: Environment). */
export function envFileFor(nodeEnv: string | undefined): string {
  return nodeEnv === 'test' ? '.testenv' : '.env';
}

/** Loads the env file into `process.env`. Variables that are already set are never overridden. */
export function loadEnvFile(nodeEnv: string | undefined = process.env.NODE_ENV): void {
  dotenv.config({ path: resolve(process.cwd(), envFileFor(nodeEnv)), quiet: true });
}

loadEnvFile();

/** `ADMIN_EMAIL=` in a .env file means "not set", so an empty string becomes undefined. */
const emptyAsUnset = (value: unknown) => (value === '' ? undefined : value);

/** A token lifetime such as `15m` or `7d`, as `jsonwebtoken` reads it. */
const duration = (fallback: string) =>
  z
    .string()
    .regex(/^\d+(ms|s|m|h|d|w|y)$/, 'must be a duration such as 15m, 12h or 7d')
    .default(fallback);

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    MONGODB_URI: z.string().min(1),
    /** Signs access tokens (lecture 02 A). */
    TOKEN_SECRET: z.string().min(32),
    TOKEN_EXPIRATION: duration('15m'),
    /** Signs refresh tokens; a different secret keeps the two kinds of token apart. */
    REFRESH_TOKEN_SECRET: z.string().min(32),
    REFRESH_TOKEN_EXPIRATION: duration('7d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),
    ADMIN_EMAIL: z.preprocess(emptyAsUnset, z.email().optional()),
    ADMIN_PASSWORD: z.preprocess(emptyAsUnset, z.string().min(1).optional()),
  })
  .refine((env) => env.REFRESH_TOKEN_SECRET !== env.TOKEN_SECRET, {
    path: ['REFRESH_TOKEN_SECRET'],
    error: 'must be different from TOKEN_SECRET',
  });

export type Config = z.infer<typeof envSchema>;

/** Parses the environment once; throws an Error whose message names each bad variable. */
export function parseEnv(env: Record<string, string | undefined>): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration. ${problems}`);
  }
  return result.data;
}

/** Parses the environment; on failure prints the message and exits the process (AD-10). */
export function loadConfig(
  env: Record<string, string | undefined> = process.env,
  exit: (code: number) => never = process.exit,
): Config {
  try {
    return parseEnv(env);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return exit(1);
  }
}

/** The only source of environment values for the whole app. */
export const config: Config = loadConfig();
