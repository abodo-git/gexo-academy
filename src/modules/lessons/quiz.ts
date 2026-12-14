/**
 * Marking a quiz, on the server, and never before the learner submits.
 *
 * `quiz-inline` used to render its answer key into the page: the correct option was marked in the
 * HTML for anyone who opened the source. Phase 4's acceptance says the correct answers must not be
 * in the client payload before submission, so the marking moved here: the page sends what the
 * learner chose, and this module answers right or wrong.
 *
 * The block is found by its index in the stored version, not by anything the client sends, so a
 * request cannot invent a block whose key is easier.
 */
import { and, desc, eq } from 'drizzle-orm';
import { lessons, lessonVersions } from '@/db/schema';
import { db } from '@/lib/db';
import { withChallenges } from '@/modules/catalog/lesson-kind';

export interface QuizVerdict {
  readonly correct: boolean;
  /** The right options, sent only after a submission: the reader can learn from a wrong answer. */
  readonly answers: readonly number[];
  readonly explanation?: string;
}

interface QuizBlock {
  readonly type: string;
  readonly answers?: readonly number[];
  readonly explanation?: string;
}

function isQuiz(block: unknown): block is QuizBlock {
  return typeof block === 'object' && block !== null && (block as { type?: string }).type === 'quiz-inline';
}

/** The quiz blocks of one lesson's current version, in the order the page renders them. */
async function quizzesOf(slug: string): Promise<readonly QuizBlock[]> {
  // The version the reader is looking at: the published one when there is one, otherwise the
  // newest draft. A draft has no `currentVersionId` - publishing sets it - and joining on it alone
  // made every quiz in a draft unmarkable (the request answered 404). A published lesson with a
  // newer unsaved draft must still mark against the published text, which is what a visitor read.
  const lessonRows = await db
    .select({ id: lessons.id, currentVersionId: lessons.currentVersionId })
    .from(lessons)
    // A quiz lives in a lesson or in a chapter's challenge, and both are marked the same way.
    .where(and(eq(lessons.slug, slug), withChallenges()))
    .limit(1);
  const lesson = lessonRows[0];
  if (!lesson) return [];

  const versionRows = lesson.currentVersionId
    ? await db
        .select({ content: lessonVersions.content })
        .from(lessonVersions)
        .where(eq(lessonVersions.id, lesson.currentVersionId))
        .limit(1)
    : await db
        .select({ content: lessonVersions.content })
        .from(lessonVersions)
        .where(eq(lessonVersions.lessonId, lesson.id))
        .orderBy(desc(lessonVersions.version))
        .limit(1);

  const content = versionRows[0]?.content as { read?: { blocks?: unknown[] } } | undefined;
  return (content?.read?.blocks ?? []).filter(isQuiz);
}

export async function markQuiz(
  slug: string,
  index: number,
  chosen: readonly number[],
): Promise<QuizVerdict | null> {
  const quizzes = await quizzesOf(slug);
  const quiz = quizzes[index];
  if (!quiz?.answers) return null;
  const right = [...quiz.answers].sort((left, right) => left - right);
  const given = [...new Set(chosen)].sort((left, right) => left - right);
  const correct = right.length === given.length && right.every((value, at) => value === given[at]);
  return {
    correct,
    answers: right,
    ...(quiz.explanation ? { explanation: quiz.explanation } : {}),
  };
}
