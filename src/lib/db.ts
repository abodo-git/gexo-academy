/**
 * One database module, one driver: postgres.js against DATABASE_URL.
 *
 * Locally DATABASE_URL points at the Postgres server started by
 * `npm run db:server`; in production it points at the hosted database. The
 * schema and the SQL migrations are the same files in both places.
 */
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { schema } from '@/db/schema';
import { env } from './env';

function createDb() {
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set. Start the database with npm run db:server.');
  }
  const client = postgres(env.DATABASE_URL, {
    // One connection by default: the local Postgres shim serves one client at a
    // time, and a dev machine does not need a pool. Production raises this.
    max: Number(process.env.DATABASE_POOL_MAX ?? 1),
    prepare: false,
    idle_timeout: 0,
  });
  return drizzle(client, { schema });
}

type Client = ReturnType<typeof createDb>;
const globalForDb = globalThis as unknown as { __gexoDb?: Client };

export const db: Client = globalForDb.__gexoDb ?? createDb();
globalForDb.__gexoDb = db;
