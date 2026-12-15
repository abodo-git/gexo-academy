/**
 * The question bank: what a page may see, and the only code that records an attempt.
 *
 * The rule the acceptance names - correct answers must not be in the client payload before
 * submission - is kept here rather than in a component: `listQuestions` returns `PublicQuestion`,
 * a shape that has no answer field at all, so a page cannot leak a key by forgetting to hide it.
 * `submitAnswer` marks with `markAnswer`, records the attempt, and only then returns the verdict.
 */
import { and, asc, desc, eq } from 'drizzle-orm';
import { lessons, questionAttempts, questions } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { type Answer, markAnswer, type Question, type Verdict } from '@/modules/assessment/questions';
import { withChallenges } from '@/modules/catalog/lesson-kind';

/** What a page gets: the question without its answer. No field to leak. */
export interface PublicQuestion {
  readonly id: string;
  readonly kind: Question['kind'];
  readonly prompt: string;
  /** The choices, for the kinds that have them. Never which one is right. */
  readonly options?: readonly string[];
  /** The items to put in order, for the `order` kind. */
  readonly items?: readonly string[];
  /** The two columns of a match question. */
  readonly left?: readonly string[];
  readonly right?: readonly string[];
}

export interface AttemptResult extends Verdict {
  readonly questionId: string;
  /** How many times this person has answered this question, this attempt included. */
  readonly attempts: number;
}

function isQuestion(value: unknown): value is Question {
  return typeof value === 'object' && value !== null && typeof (value as { kind?: string }).kind === 'string';
}

/** Strip the answer. Exported so the test can feed it an invented question that has a key in it. */
export function publicQuestion(row: {
  readonly id: string;
  readonly prompt: string;
  readonly payload: unknown;
}): PublicQuestion | null {
  const question = row.payload;
  if (!isQuestion(question)) return null;
  switch (question.kind) {
    case 'single':
    case 'multiple':
      return { id: row.id, kind: question.kind, prompt: row.prompt, options: question.options };
    case 'order':
      return { id: row.id, kind: 'order', prompt: row.prompt, items: question.items };
    case 'match':
      return {
        id: row.id,
        kind: 'match',
        prompt: row.prompt,
        left: question.pairs.map((pair) => pair.left),
        right: question.pairs.map((pair) => pair.right).sort((a, b) => a.localeCompare(b)),
      };
    case 'short':
    case 'numeric':
    case 'true-false':
      return { id: row.id, kind: question.kind, prompt: row.prompt };
  }
}

/** The questions of one lesson, in order, without any answer. */
export async function listQuestions(
  _actor: Actor | null,
  lessonSlug: string,
): Promise<readonly PublicQuestion[]> {
  const lessonRows = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(and(eq(lessons.slug, lessonSlug), withChallenges()))
    .limit(1);
  const lesson = lessonRows[0];
  if (!lesson) return [];

  const rows = await db
    .select({ id: questions.id, prompt: questions.prompt, payload: questions.payload })
    .from(questions)
    .where(eq(questions.lessonId, lesson.id))
    .orderBy(asc(questions.position));

  return rows
    .map((row) => publicQuestion(row))
    .filter((question): question is PublicQuestion => question !== null);
}

/**
 * Mark one answer, record it, and answer with the verdict.
 *
 * The question is read by id from the database: a request cannot invent an easier question, and the
 * key never travels to the client before this call.
 */
export async function submitAnswer(
  actor: Actor | null,
  questionId: string,
  answer: Answer,
): Promise<AttemptResult | null> {
  const rows = await db
    .select({ id: questions.id, payload: questions.payload })
    .from(questions)
    .where(eq(questions.id, questionId))
    .limit(1);
  const row = rows[0];
  if (!row || !isQuestion(row.payload)) return null;

  const verdict = markAnswer(row.payload, answer);
  // An attempt is recorded for a signed-in person; an anonymous visitor is still marked, but there
  // is nobody to record it against.
  if (actor && can(actor, 'progress:update')) {
    await db.insert(questionAttempts).values({
      userId: actor.id,
      questionId,
      correct: verdict.correct,
      answer,
    });
  }
  const attempts = actor ? (await recentAttempts(actor, questionId, 100)).length : 0;
  return { questionId, attempts, ...verdict };
}

/** The newest attempts of one person on one question, for a page that shows what they tried. */
export async function recentAttempts(
  actor: Actor | null,
  questionId: string,
  limit = 5,
): Promise<readonly { readonly correct: boolean; readonly at: Date }[]> {
  if (!actor || !can(actor, 'progress:update')) return [];
  const rows = await db
    .select({ correct: questionAttempts.correct, at: questionAttempts.createdAt })
    .from(questionAttempts)
    .where(and(eq(questionAttempts.userId, actor.id), eq(questionAttempts.questionId, questionId)))
    .orderBy(desc(questionAttempts.createdAt))
    .limit(limit);
  return rows;
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const WRITER = 'src/modules/assessment/bank.ts';
/** The guard's own file holds the pattern it searches for; the test asserts it writes nothing but
 *  through `submitAnswer`. */
const ALLOWED = new Set([WRITER, 'src/db/schema.ts']);
const WRITE = /insert\(questionAttempts\)|\.values\(\s*\{[^}]*correct:/;

export function attemptWritesOutsideTheWriter(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (ALLOWED.has(file.path)) continue;
    if (WRITE.test(file.text)) offenders.push(file.path);
  }
  return offenders;
}
