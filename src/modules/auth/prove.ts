/**
 * Proving a code, in one place, so enrolment and sign-in cannot disagree about what "proved" means.
 *
 * Two rules live here and nowhere else:
 *
 * 1. A code is used once. Accepting one records the thirty-second step it belonged to, and the write is conditional
 *    on that step being newer than the last one accepted - so two submissions of the same code are a race the
 *    database settles, not a read-then-write that both callers win.
 * 2. A backup code is used once and is never stored in clear. The matched hash is removed with a compare-and-swap
 *    on the exact string that was read, so the same code cannot be spent twice by two requests at once.
 *
 * It answers with a word rather than a boolean because the screen has to say different things: a code from the
 * previous window reads as "try the next one", a code already used reads as "that one is spent", and a wrong code
 * reads as wrong. A single "no" would make a clock that is a minute off look like a broken account.
 */
import { and, eq, isNull, lt, or } from 'drizzle-orm';
import { twoFactor } from '@/db/schema';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { findBackupCode, hashBackupCode, verifyTotpStep } from './totp';

export type ProveResult = 'accepted' | 'wrong' | 'shape' | 'spent' | 'no-secret';

/** The secret row for an account, if it has one. */
async function secretFor(userId: string) {
  const rows = await db
    .select({
      id: twoFactor.id,
      secret: twoFactor.secret,
      backupCodes: twoFactor.backupCodes,
      lastUsedStep: twoFactor.lastUsedStep,
    })
    .from(twoFactor)
    .where(eq(twoFactor.userId, userId))
    .limit(1);
  return rows[0] ?? null;
}

/** A six-digit code from the authenticator, accepted at most once per step. */
export async function proveCode(userId: string, code: string, now = Date.now()): Promise<ProveResult> {
  const row = await secretFor(userId);
  if (!row) return 'no-secret';

  const given = code.trim();
  if (!/^\d{6}$/.test(given)) return 'shape';

  const step = verifyTotpStep(row.secret, given, now);
  if (step === null) return 'wrong';

  // The database is the authority on reuse: the row only moves if this step is newer than the last accepted one.
  const written = await db
    .update(twoFactor)
    .set({ lastUsedStep: step })
    .where(
      and(eq(twoFactor.id, row.id), or(isNull(twoFactor.lastUsedStep), lt(twoFactor.lastUsedStep, step))),
    )
    .returning({ id: twoFactor.id });
  return written.length === 1 ? 'accepted' : 'spent';
}

/** A backup code: matched against the hashes, then removed in the same breath. */
export async function proveBackupCode(userId: string, input: string, now = Date.now()): Promise<ProveResult> {
  const row = await secretFor(userId);
  if (!row) return 'no-secret';

  const hashes = JSON.parse(row.backupCodes) as string[];
  const index = findBackupCode(hashes, input, env.BETTER_AUTH_SECRET);
  if (index === -1) return 'wrong';

  const rest = hashes.filter((_, at) => at !== index);
  const written = await db
    .update(twoFactor)
    .set({
      backupCodes: JSON.stringify(rest),
      backupCodesRemaining: rest.length,
      // A backup code is a way in when the phone is gone, so it also sets the clock forward: the code that was
      // live at the same moment cannot then be replayed.
      lastUsedStep: Math.floor(now / 1000 / 30),
    })
    .where(and(eq(twoFactor.id, row.id), eq(twoFactor.backupCodes, row.backupCodes)))
    .returning({ id: twoFactor.id });
  return written.length === 1 ? 'accepted' : 'spent';
}

/** The hashes a fresh enrolment stores: the codes themselves are shown once and never kept. */
export function hashCodes(codes: readonly string[]): string[] {
  return codes.map((code) => hashBackupCode(code, env.BETTER_AUTH_SECRET));
}
