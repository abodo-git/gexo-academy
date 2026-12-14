/**
 * Apply drizzle/*.sql to DATABASE_URL. The same migration files run locally and
 * in production, so the two cannot drift.
 */
import './load-env.ts';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set. Start the database with npm run db:server first.');
}

const client = postgres(url, { max: 1, prepare: false });
await migrate(drizzle(client), { migrationsFolder: './drizzle' });
await client.end();
console.log(`migrations applied to ${url.replace(/:[^:@/]+@/, ':***@')}`);
