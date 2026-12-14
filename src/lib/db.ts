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
  const raw = postgres(env.DATABASE_URL, {
    // One connection by default: the local Postgres shim serves one client at a
    // time, and a dev machine does not need a pool. Production raises this.
    max: Number(process.env.DATABASE_POOL_MAX ?? 1),
    prepare: false,
    idle_timeout: 0,
  });
  // Every query is timed, and a slow one is printed with its own SQL. A gate that fails on a
  // spec that changes from run to run needs a number with a name, not a hypothesis: this is
  // where the number comes from. Off unless SLOW_QUERY_MS is set.
  const slowMs = Number(process.env.SLOW_QUERY_MS ?? 0);
  const client =
    slowMs > 0
      ? (new Proxy(raw, {
          get(target, prop, receiver) {
            const value = Reflect.get(target, prop, receiver);
            if (typeof value !== 'function') return value;
            return (...args: unknown[]) => {
              const started = Date.now();
              const run = (value as (...inner: unknown[]) => unknown).apply(target, args);
              if (run instanceof Promise) {
                return run.then((result) => {
                  const took = Date.now() - started;
                  if (took >= slowMs) {
                    const first = args[0];
                    const sqlText =
                      typeof first === 'string'
                        ? first
                        : Array.isArray((first as { strings?: string[] })?.strings)
                          ? ((first as { strings: string[] }).strings.join('?') ?? '')
                          : String(first);
                    console.log('[slow-query] ' + took + 'ms ' + sqlText.replace(/\s+/g, ' ').slice(0, 160));
                  }
                  return result;
                });
              }
              return run;
            };
          },
        }) as typeof raw)
      : raw;

  return drizzle(client, { schema });
}

type Client = ReturnType<typeof createDb>;
const globalForDb = globalThis as unknown as { __gexoDb?: Client };

export const db: Client = globalForDb.__gexoDb ?? createDb();
globalForDb.__gexoDb = db;
