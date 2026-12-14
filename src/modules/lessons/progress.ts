/**
 * Lesson progress, written only here.
 *
 * Two rules this file exists to keep:
 * - progress is the learner's own row, so a person may only write their own, and an
 *   anonymous visitor has none;
 * - a step is recorded by id, so inserting a step above a finished one does not move
 *   that person's tick onto a different step.
 */
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { lessons, progress } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { lessonsOnly } from '@/modules/catalog/lesson-kind';
import { getProof, syncCompletion } from './proofs';

export interface LessonProgress {
  readonly stepsDone: readonly string[];
  readonly lastStep: string | null;
  readonly state: 'in_progress' | 'completed';
  readonly completedAt: Date | null;
}

const EMPTY: LessonProgress = { stepsDone: [], lastStep: null, state: 'in_progress', completedAt: null };

export async function getProgress(actor: Actor | null, lessonId: string): Promise<LessonProgress> {
  if (!actor || !can(actor, 'progress:update')) return EMPTY;

  const rows = await db
    .select({
      stepsDone: progress.stepsDone,
      lastStep: progress.lastStep,
      state: progress.state,
      completedAt: progress.completedAt,
    })
    .from(progress)
    .where(and(eq(progress.userId, actor.id), eq(progress.lessonId, lessonId)))
    .limit(1);

  const row = rows[0];
  if (!row) return EMPTY;
  return { stepsDone: row.stepsDone, lastStep: row.lastStep, state: row.state, completedAt: row.completedAt };
}

export interface MarkStepResult {
  readonly ok: boolean;
  readonly progress: LessonProgress;
}

/**
 * Mark one step done or not done. The lesson's whole step list is passed in, so
 * membership is decided against the lesson as stored rather than against a count
 * somebody remembered.
 *
 * Ticking the last step asks the other half of the rule: a lesson is finished only when
 * every step is done and a proof is auto_ok or accepted. The learner can reach that in
 * either order, so this door asks too, through the same function a reviewer's accept
 * uses. Without that, ticking the last step after an accepted proof left the lesson
 * in_progress for good - work finished and never marked finished.
 */
export async function setStepDone(
  actor: Actor | null,
  lessonId: string,
  stepId: string,
  done: boolean,
  allStepIds: readonly string[],
): Promise<MarkStepResult> {
  if (!actor || !can(actor, 'progress:update')) return { ok: false, progress: EMPTY };
  if (!allStepIds.includes(stepId)) return { ok: false, progress: await getProgress(actor, lessonId) };

  const current = await getProgress(actor, lessonId);
  const next = new Set(current.stepsDone);
  if (done) next.add(stepId);
  else next.delete(stepId);

  const stepsDone = [...next];
  const values = {
    userId: actor.id,
    lessonId,
    stepsDone,
    lastStep: stepId,
    updatedAt: new Date(),
  };

  await db
    .insert(progress)
    .values(values)
    .onConflictDoUpdate({
      target: [progress.userId, progress.lessonId],
      // Not one word about state or completedAt here: a tick records the tick, and
      // syncCompletion below decides what that means for the lesson. This file is outside
      // the allowlist in completion-writes.ts, so a stray write here fails a test.
      set: {
        stepsDone: values.stepsDone,
        lastStep: values.lastStep,
        updatedAt: values.updatedAt,
      },
    });

  // Completion follows the facts in both directions: ticking the last step can finish a
  // lesson whose proof is accepted, and unticking one takes the finish away.
  const proof = await getProof(actor, lessonId);
  await syncCompletion(actor.id, lessonId, proof?.status ?? null);

  return { ok: true, progress: await getProgress(actor, lessonId) };
}

/** Lessons this person has started. */
export async function listStartedLessons(actor: Actor | null): Promise<ReadonlySet<string>> {
  if (!actor || !can(actor, 'progress:update')) return new Set();
  const rows = await db
    .select({ lessonId: progress.lessonId })
    .from(progress)
    .where(eq(progress.userId, actor.id));
  return new Set(rows.map((row) => row.lessonId));
}

/** The lesson row for a slug, for a caller that already knows the reader may see it. */
export async function lessonIdForSlug(slug: string): Promise<string | null> {
  const rows = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.slug, slug)).limit(1);
  return rows[0]?.id ?? null;
}

/** A person's own lessons, for the two places that show them: the catalogue marks
 *  every lesson, the home page offers the one they left open. */
export async function progressByLesson(
  actor: Actor | null,
): Promise<ReadonlyMap<string, 'in_progress' | 'completed'>> {
  if (!actor || !can(actor, 'progress:update')) return new Map();
  const rows = await db
    .select({ lessonId: progress.lessonId, state: progress.state })
    .from(progress)
    .where(eq(progress.userId, actor.id));
  return new Map(rows.map((row) => [row.lessonId, row.state]));
}

export interface ResumeLesson {
  readonly slug: string;
  readonly title: string;
}

/** The lessons this person started and has not finished, newest first. A finished
 *  lesson is not "resume", and a draft is not the learner's to resume. */
export async function listResumeLessons(actor: Actor | null, limit = 3): Promise<readonly ResumeLesson[]> {
  if (!actor || !can(actor, 'progress:update')) return [];
  return db
    .select({ slug: lessons.slug, title: lessons.title })
    .from(progress)
    .innerJoin(lessons, eq(lessons.id, progress.lessonId))
    .where(
      and(
        eq(progress.userId, actor.id),
        eq(progress.state, 'in_progress'),
        // Same predicate as the catalogue: a lesson that is archived is not a lesson
        // this person is part way through, however the date column still reads.
        eq(lessons.status, 'published'),
        isNotNull(lessons.publishedAt),
        lessonsOnly(),
      ),
    )
    .orderBy(desc(progress.updatedAt))
    .limit(limit);
}
