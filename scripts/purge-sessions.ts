/**
 * The same purge the app runs on sign-in, for a host that also has cron.
 *
 * The app's own purge is the thing that enforces the retention rule - a session row's `ip_address` lives exactly as
 * long as the row - but it only runs when somebody signs in. On a quiet installation that could be a while, so this
 * is the belt: run it daily from cron and the table cannot grow without bound.
 */
import './load-env.ts';
import { asc, lte } from 'drizzle-orm';
import { session } from '../src/db/schema.ts';
import { db } from '../src/lib/db.ts';
import { purgeExpiredSessions } from '../src/modules/auth/session-retention.ts';

const oldest = await db
  .select({ expiresAt: session.expiresAt })
  .from(session)
  .where(lte(session.expiresAt, new Date()))
  .orderBy(asc(session.expiresAt))
  .limit(1);

const outcome = await purgeExpiredSessions();
const ageDays = oldest[0] ? Math.round((Date.now() - oldest[0].expiresAt.getTime()) / 86_400_000) : 0;
console.log(
  `purge: ${outcome.count} expired session(s) deleted` +
    (oldest[0] ? `, the oldest had been expired for ${ageDays} day(s)` : ''),
);
process.exit(0);
