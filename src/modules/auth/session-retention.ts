/**
 * The retention rule for a session's `ip_address`: the address lives exactly as long as the session row does.
 *
 * Nothing here decides when a session ends - `expiresIn` does that, and the auth library already refuses an expired
 * session. What the library does not do is remove the row, and the row carries the address the person signed in from.
 * A session table that only grows keeps that address for as long as the database lives, which is longer than any
 * policy would promise. So expired rows are deleted, and the purge is what makes the retention rule true rather than
 * aspirational.
 *
 * It is called when a session is created, which is the one moment the app is already touching this table, and it
 * deletes every expired row rather than one: a person who signs in once a month is not the only one who needs it.
 */
import { lte } from 'drizzle-orm';
import { session } from '@/db/schema';
import { db } from '@/lib/db';
import { log } from '@/lib/log';

/** How many ids a log line carries. The count is the number; the ids are what make one row provable. */
const IDS_IN_LOG = 20;

export interface PurgeOutcome {
  readonly count: number;
  readonly ids: readonly string[];
}

/** Delete every session row that expired at or before `now`, and say which ones went. */
export async function purgeExpiredSessions(now = new Date()): Promise<PurgeOutcome> {
  const deleted = await db.delete(session).where(lte(session.expiresAt, now)).returning({ id: session.id });
  const ids = deleted.map((row) => row.id);
  log.info({ event: 'session.purge', count: ids.length, ids: ids.slice(0, IDS_IN_LOG) });
  return { count: ids.length, ids };
}
