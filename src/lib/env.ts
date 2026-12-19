/**
 * The environment contract. Read once, fail loudly, and never reach for
 * process.env anywhere else. Secrets are env only, never in a table.
 */
import { z } from 'zod';

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  /** When set the app talks to a real Postgres. Unset: embedded Postgres (PGlite). */
  DATABASE_URL: z.string().optional(),
  /** Where the embedded Postgres keeps its files. Ignored when DATABASE_URL is set. */
  PGLITE_DIR: z.string().default('.dev/pgdata'),
  BETTER_AUTH_SECRET: z.string().min(32, 'BETTER_AUTH_SECRET must be at least 32 characters'),
  BETTER_AUTH_URL: z.string().default('http://127.0.0.1:3100'),
  /** The public origin, used where an absolute url is required: the sitemap and the structured data. */
  SITE_URL: z.string().url().optional(),
  /**
   * Google sign-in. Both or neither: with neither set the provider is not registered, no Google button appears and
   * nothing else changes. The client id is public; the secret is a secret and comes in through the vault.
   */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
});

export type Env = z.infer<typeof Env>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = Env.safeParse(source);
  if (!result.success) {
    const detail = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ');
    throw new Error(`Invalid environment: ${detail}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
