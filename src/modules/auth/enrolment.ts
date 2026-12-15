/**
 * Whether an account has a second factor switched on.
 *
 * One column, read in one place: `getActor` decides what roles a request carries from it, and the account page
 * says why when the answer is no. Keeping the read here means the two cannot disagree about what "enrolled" means.
 */
import { eq } from 'drizzle-orm';
import { sessionSecondFactor, twoFactor, user } from '@/db/schema';
import { db } from '@/lib/db';

export async function secondFactorEnrolled(userId: string): Promise<boolean> {
  const rows = await db
    .select({ enabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.enabled ?? false;
}

/** How many backup codes an account has left, so the screen can say when it is time to mint a new set. */
export async function backupCodesLeft(userId: string): Promise<number> {
  const rows = await db
    .select({ left: twoFactor.backupCodesRemaining })
    .from(twoFactor)
    .where(eq(twoFactor.userId, userId))
    .limit(1);
  return rows[0]?.left ?? 0;
}

/** Has this session proved the second factor? A session with no row has not. */
export async function sessionProved(sessionId: string): Promise<boolean> {
  const rows = await db
    .select({ sessionId: sessionSecondFactor.sessionId })
    .from(sessionSecondFactor)
    .where(eq(sessionSecondFactor.sessionId, sessionId))
    .limit(1);
  return rows.length === 1;
}

/** Record that this session gave a code, so the pages it asks for next are answered. */
export async function markSessionProved(sessionId: string): Promise<void> {
  await db.insert(sessionSecondFactor).values({ sessionId }).onConflictDoNothing();
}
