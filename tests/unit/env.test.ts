import { describe, expect, it } from 'vitest';
import { parseEnv } from '@/lib/env';

describe('parseEnv', () => {
  it('accepts a valid environment and applies the defaults', () => {
    const env = parseEnv({ BETTER_AUTH_SECRET: 'x'.repeat(40) });
    expect(env.NODE_ENV).toBe('development');
    expect(env.BETTER_AUTH_URL).toBe('http://127.0.0.1:3100');
    expect(env.PGLITE_DIR).toBe('.dev/pgdata');
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it('refuses a missing secret', () => {
    expect(() => parseEnv({})).toThrowError(/BETTER_AUTH_SECRET/);
  });

  it('refuses a secret shorter than 32 characters', () => {
    expect(() => parseEnv({ BETTER_AUTH_SECRET: 'short' })).toThrowError(/at least 32/);
  });

  it('refuses an unknown NODE_ENV', () => {
    expect(() => parseEnv({ BETTER_AUTH_SECRET: 'x'.repeat(40), NODE_ENV: 'staging' })).toThrowError(
      /NODE_ENV/,
    );
  });
});
