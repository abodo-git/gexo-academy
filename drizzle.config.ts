/**
 * drizzle-kit generates the SQL migrations from src/db/schema.ts. Applying them
 * is scripts/migrate.ts, because the same SQL has to run on the embedded
 * Postgres locally and on a hosted Postgres in production.
 */
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

/** Read .env.local without adding a dotenv dependency. */
function loadLocalEnv(): void {
  if (!existsSync('.env.local')) return;
  for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match?.[1] && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2];
    }
  }
}

loadLocalEnv();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  strict: true,
  verbose: true,
  dbCredentials: { url: process.env.DATABASE_URL ?? 'postgres://localhost:5432/gexo_academy' },
});
