/**
 * Lesson progress, written only here.
 *
 * Two rules this file exists to keep:
 * - progress is the learner's own row, so a person may only write their own, and an
 *   anonymous visitor has none;
 * - a step is recorded by id, so inserting a step above a finished one does not move
 *   that person's tick onto a different step.
 */
import { and, eq } from 'drizzle-orm';
import { lessons, progress } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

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
 * Completion deliberately stops at the steps for now: ref 05 and the review decision
 * require a proof that is auto_ok or accepted before a lesson counts as finished, and
 * that half arrives with proof submission. Until then the state stays in_progress,
 * which is honest rather than a completion nobody earned.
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
    state: 'in_progress' as const,
    updatedAt: new Date(),
  };

  await db
    .insert(progress)
    .values(values)
    .onConflictDoUpdate({
      target: [progress.userId, progress.lessonId],
      set: { stepsDone: values.stepsDone, lastStep: values.lastStep, updatedAt: values.updatedAt },
    });

  return { ok: true, progress: { ...current, stepsDone, lastStep: stepId, state: 'in_progress' } };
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
