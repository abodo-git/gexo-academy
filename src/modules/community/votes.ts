/**
 * Votes on answers.
 *
 * One value per person per answer, held in one row: pressing the direction you already chose takes the vote
 * back, pressing the other flips it. That is the whole rule, and it is pure (`voteOutcome`) so all three
 * presses are tested without a database.
 *
 * A person cannot vote on their own answer. That is not politeness: a score its author can raise is a score
 * nobody should trust, and the button is hidden for the same reason the service refuses.
 */
import { and, eq, inArray, sql } from 'drizzle-orm';
import { questionVotes } from '@/db/schema';
import { db } from '@/lib/db';
import type { Actor } from '@/lib/policy';

export type VoteValue = 1 | -1;

/** What a press does to a person's current vote: null means the row goes away. */
export function voteOutcome(current: VoteValue | null, pressed: VoteValue): VoteValue | null {
  if (current === pressed) return null;
  return pressed;
}

export type VoteRefusal = 'not-signed-in' | 'own-answer' | 'bad-value';

export function voteRefusal(input: {
  readonly signedIn: boolean;
  readonly isAuthor: boolean;
  readonly value: number;
}): VoteRefusal | null {
  if (!input.signedIn) return 'not-signed-in';
  if (input.value !== 1 && input.value !== -1) return 'bad-value';
  if (input.isAuthor) return 'own-answer';
  return null;
}

export interface VoteTally {
  readonly score: number;
  readonly mine: VoteValue | null;
}

/** The scores for a set of answers, and this person's own vote on each. */
export async function talliesFor(
  answerIds: readonly string[],
  userId: string | null,
): Promise<Map<string, VoteTally>> {
  const tallies = new Map<string, VoteTally>();
  for (const id of answerIds) tallies.set(id, { score: 0, mine: null });
  if (answerIds.length === 0) return tallies;

  const rows = await db
    .select({
      questionId: questionVotes.questionId,
      value: questionVotes.value,
      userId: questionVotes.userId,
    })
    .from(questionVotes)
    .where(inArray(questionVotes.questionId, [...answerIds]));
  for (const row of rows) {
    const current = tallies.get(row.questionId);
    if (!current) continue;
    tallies.set(row.questionId, {
      score: current.score + row.value,
      mine: row.userId === userId ? (row.value as VoteValue) : current.mine,
    });
  }
  return tallies;
}

/** Record, flip or remove one person's vote on one answer. */
export async function vote(
  actor: Actor | null,
  answerId: string,
  value: number,
  answerAuthorId: string,
): Promise<
  { readonly ok: true; readonly outcome: VoteValue | null } | { readonly ok: false; readonly reason: string }
> {
  const refused = voteRefusal({ signedIn: actor !== null, isAuthor: actor?.id === answerAuthorId, value });
  if (refused || !actor) return { ok: false, reason: refused ?? 'not-signed-in' };
  const pressed = value as VoteValue;

  const existing = await db
    .select({ value: questionVotes.value })
    .from(questionVotes)
    .where(and(eq(questionVotes.questionId, answerId), eq(questionVotes.userId, actor.id)))
    .limit(1);
  const outcome = voteOutcome((existing[0]?.value as VoteValue | undefined) ?? null, pressed);

  if (outcome === null) {
    await db
      .delete(questionVotes)
      .where(and(eq(questionVotes.questionId, answerId), eq(questionVotes.userId, actor.id)));
    return { ok: true, outcome: null };
  }

  await db
    .insert(questionVotes)
    .values({ questionId: answerId, userId: actor.id, value: outcome })
    .onConflictDoUpdate({
      target: [questionVotes.questionId, questionVotes.userId],
      set: { value: outcome, createdAt: sql`now()` },
    });
  return { ok: true, outcome };
}
