import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

/**
 * Is this instance able to serve? One query, and the answer is the database's.
 *
 * A health check that answers 200 because the process is running tells a load balancer nothing: the process runs
 * fine while the database is unreachable, and that is the failure worth restarting for. So this asks the database
 * something trivial and reports 503 when it cannot answer.
 *
 * It is deliberately public: a probe that needs a session is a probe a load balancer cannot use, and it says nothing
 * about anyone - no version, no counts, no configuration.
 */
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: 'ok' }, { headers: { 'cache-control': 'no-store' } });
  } catch {
    return Response.json(
      { status: 'unavailable' },
      { status: 503, headers: { 'cache-control': 'no-store' } },
    );
  }
}
