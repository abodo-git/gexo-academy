/**
 * Deleting an account, and what it does not delete.
 *
 * The decision this file records: the person goes, the rows that are only theirs go with them, and two kinds of
 * record survive on purpose.
 *
 * - The certificate survives, with the link to the account cut (`user_id` is set to null, not cascaded). It is a
 *   document issued at a moment, and a stranger holding its code may be checking it years later; a delete that
 *   turned every issued code into a 404 would punish the person who earned it. What goes is the connection to the
 *   account - there is no user left to join to.
 * - The audit log survives. It is the record of who did what in the academy, and the owner answers for it; a
 *   deletion that erased the trail of its own privileged actions would be the one hole in that record. It holds
 *   the actor's email as it was, and no foreign key to a user that no longer exists.
 *
 * Everything else - progress, proofs, reviews, votes, notifications, sessions, entitlements - is deleted by the
 * cascade on `user`, which is what "delete my account" has to mean.
 */
import { eq } from 'drizzle-orm';
import { certificates, user, userRoles } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

export type DeletionRefusal = 'not-signed-in' | 'confirmation-mismatch' | 'last-owner';

/** What the person has to type: their own email, because a delete deserves a deliberate act and not a slip. */
export function deletionRefusal(input: {
  readonly signedIn: boolean;
  readonly typed: string;
  readonly email: string;
  readonly isLastOwner: boolean;
}): DeletionRefusal | null {
  if (!input.signedIn) return 'not-signed-in';
  if (input.typed.trim().toLowerCase() !== input.email.trim().toLowerCase()) return 'confirmation-mismatch';
  // An academy with no owner has nobody who can answer for it, so the last one is refused rather than warned.
  if (input.isLastOwner) return 'last-owner';
  return null;
}

export interface DeletionOutcome {
  readonly ok: boolean;
  readonly reason?: DeletionRefusal;
}

export async function deleteAccount(actor: Actor | null, typed: string): Promise<DeletionOutcome> {
  if (!actor) return { ok: false, reason: 'not-signed-in' };
  if (!can(actor, 'progress:update')) return { ok: false, reason: 'not-signed-in' };

  // An academy with no owner has nobody who can answer for it, so the last one is refused rather than warned.
  const owners = await db
    .select({ userId: userRoles.userId })
    .from(userRoles)
    .where(eq(userRoles.role, 'owner'));
  const isLastOwner = actor.roles.includes('owner') && owners.length <= 1;

  const refusal = deletionRefusal({
    signedIn: true,
    typed,
    email: actor.email,
    isLastOwner,
  });
  if (refusal) return { ok: false, reason: refusal };

  await db.transaction(async (tx) => {
    // The link is cut first: a certificate row with a user id that is about to disappear would be a dangling
    // reference for the length of the transaction.
    await tx.update(certificates).set({ userId: null }).where(eq(certificates.userId, actor.id));
    await tx.delete(user).where(eq(user.id, actor.id));
  });

  return { ok: true };
}
