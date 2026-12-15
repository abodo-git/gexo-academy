/**
 * Questions on a lesson, and the answers under them.
 *
 * Ref 10's phase 6: «Q&A (أسئلة، أجوبة، قبول، تصويت، إشراف، إشعارات)». This is the first half - asking,
 * answering and accepting - and the columns for the rest are already here: `hidden` is moderation, and a
 * vote is a second table keyed by (question, user).
 *
 * **The read check is the write check.** The route resolves the lesson through `getLessonForReading`,
 * the same question the page asks, before anything is inserted: a lesson a person cannot read is a lesson
 * they cannot ask on. A route that looked a lesson up by slug alone would let a learner post a question on
 * a draft they are refused, which is the defect class this project keeps closing.
 */
import { and, asc, eq, isNull } from 'drizzle-orm';
import { lessonQuestions } from '@/db/schema';
import { db } from '@/lib/db';
import type { Actor } from '@/lib/policy';
import { notificationDraft, writeNotification } from './notifications';
import { talliesFor, type VoteValue } from './votes';

export const QUESTION_MIN = 10;
export const QUESTION_MAX = 600;

/** Why a question or answer cannot be posted, or null when it can. Pure. */
export function bodyRefusal(body: string): 'body-short' | 'body-long' | null {
  const trimmed = body.trim();
  if (trimmed.length < QUESTION_MIN) return 'body-short';
  if (trimmed.length > QUESTION_MAX) return 'body-long';
  return null;
}

export interface QuestionView {
  readonly id: string;
  readonly body: string;
  readonly askedByMe: boolean;
  readonly accepted: boolean;
  readonly answers: readonly {
    readonly id: string;
    readonly body: string;
    readonly accepted: boolean;
    readonly answeredByMe: boolean;
    readonly score: number;
    readonly myVote: VoteValue | null;
  }[];
}

/** The questions on one lesson, oldest first, each with its answers. Hidden rows are left out for
 *  everyone but their author, which is what moderation will use. */
export async function listQuestions(lessonId: string, actor: Actor | null): Promise<readonly QuestionView[]> {
  const rows = await db
    .select({
      id: lessonQuestions.id,
      userId: lessonQuestions.userId,
      parentId: lessonQuestions.parentId,
      body: lessonQuestions.body,
      acceptedAnswerId: lessonQuestions.acceptedAnswerId,
      hidden: lessonQuestions.hidden,
      createdAt: lessonQuestions.createdAt,
    })
    .from(lessonQuestions)
    .where(eq(lessonQuestions.lessonId, lessonId))
    .orderBy(asc(lessonQuestions.createdAt));

  const visible = rows.filter((row) => !row.hidden || row.userId === actor?.id);
  // One query for every answer's score, rather than one per answer: a lesson's questions can carry many.
  const answerIds = visible.filter((row) => row.parentId !== null).map((row) => row.id);
  const tallies = await talliesFor(answerIds, actor?.id ?? null);
  return visible
    .filter((row) => row.parentId === null)
    .map((question) => ({
      id: question.id,
      body: question.body,
      askedByMe: question.userId === actor?.id,
      accepted: question.acceptedAnswerId !== null,
      createdAt: question.createdAt,
      answers: visible
        .filter((row) => row.parentId === question.id)
        .map((answer) => ({
          id: answer.id,
          body: answer.body,
          accepted: answer.id === question.acceptedAnswerId,
          answeredByMe: answer.userId === actor?.id,
          score: tallies.get(answer.id)?.score ?? 0,
          myVote: tallies.get(answer.id)?.mine ?? null,
        })),
    }));
}

/** Who wrote an answer, for the vote rule that refuses a person voting on their own. */
export async function answerAuthor(answerId: string): Promise<string | null> {
  const rows = await db
    .select({ userId: lessonQuestions.userId })
    .from(lessonQuestions)
    .where(eq(lessonQuestions.id, answerId))
    .limit(1);
  return rows[0]?.userId ?? null;
}

export type AskResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: string };

/** Ask on a lesson the caller has already been allowed to read. `lessonId` is the row the read check
 *  resolved; nothing here re-checks it, because the route cannot get here without that answer. */
export async function askQuestion(actor: Actor | null, lessonId: string, body: string): Promise<AskResult> {
  if (!actor) return { ok: false, reason: 'not-signed-in' };
  const refused = bodyRefusal(body);
  if (refused) return { ok: false, reason: refused };
  const inserted = await db
    .insert(lessonQuestions)
    .values({ lessonId, userId: actor.id, body: body.trim(), parentId: null })
    .returning({ id: lessonQuestions.id });
  return { ok: true, id: inserted[0]?.id ?? '' };
}

/** Answer a question. The parent must be a question, and must not be hidden. */
export async function answerQuestion(
  actor: Actor | null,
  questionId: string,
  body: string,
): Promise<AskResult> {
  if (!actor) return { ok: false, reason: 'not-signed-in' };
  const refused = bodyRefusal(body);
  if (refused) return { ok: false, reason: refused };
  const parent = await db
    .select({ id: lessonQuestions.id, lessonId: lessonQuestions.lessonId, hidden: lessonQuestions.hidden })
    .from(lessonQuestions)
    .where(and(eq(lessonQuestions.id, questionId), isNull(lessonQuestions.parentId)))
    .limit(1);
  const question = parent[0];
  if (!question || question.hidden) return { ok: false, reason: 'question-missing' };
  const inserted = await db
    .insert(lessonQuestions)
    .values({ lessonId: question.lessonId, userId: actor.id, body: body.trim(), parentId: questionId })
    .returning({ id: lessonQuestions.id });
  return { ok: true, id: inserted[0]?.id ?? '' };
}

/** Accept one answer to a question. Only the person who asked may, and only an answer on that question. */
export async function acceptAnswer(
  actor: Actor | null,
  questionId: string,
  answerId: string,
): Promise<AskResult> {
  if (!actor) return { ok: false, reason: 'not-signed-in' };
  const rows = await db
    .select({ id: lessonQuestions.id, userId: lessonQuestions.userId })
    .from(lessonQuestions)
    .where(and(eq(lessonQuestions.id, questionId), isNull(lessonQuestions.parentId)))
    .limit(1);
  const question = rows[0];
  if (!question) return { ok: false, reason: 'question-missing' };
  if (question.userId !== actor.id) return { ok: false, reason: 'not-your-question' };
  const answers = await db
    .select({ id: lessonQuestions.id, userId: lessonQuestions.userId, lessonId: lessonQuestions.lessonId })
    .from(lessonQuestions)
    .where(and(eq(lessonQuestions.id, answerId), eq(lessonQuestions.parentId, questionId)))
    .limit(1);
  const answer = answers[0];
  if (!answer) return { ok: false, reason: 'answer-missing' };
  await db
    .update(lessonQuestions)
    .set({ acceptedAnswerId: answerId })
    .where(eq(lessonQuestions.id, questionId));

  // The person whose answer was accepted hears about it, in the same call that accepts it: a notification
  // written by a separate step is one that can be forgotten, and one that can arrive for an acceptance that
  // never happened.
  const draft = notificationDraft({ actorId: actor.id, recipientId: answer.userId, kind: 'answer-accepted' });
  console.log('[notify] draft', JSON.stringify(draft), 'actor', actor.id, 'answerBy', answer.userId);
  if (draft)
    console.log('[notify] wrote', await writeNotification(draft, { questionId, lessonId: answer.lessonId }));
  return { ok: true, id: answerId };
}
