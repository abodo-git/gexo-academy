/**
 * Whether an account has a second factor switched on.
 *
 * One column, read in one place: `getActor` decides what roles a request carries from it, and the account page
 * says why when the answer is no. Keeping the read here means the two cannot disagree about what "enrolled" means.
 */
import { eq } from 'drizzle-orm';
import { twoFactor, user } from '@/db/schema';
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
