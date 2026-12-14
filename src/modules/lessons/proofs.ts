/**
 * Submitting a proof, and the one place a proof's status changes without a person.
 *
 * The mechanical decision is in proof-rules.ts, which has no database and no network.
 * This file does the parts that need one: storing the file, writing the row, and
 * finishing the lesson when the steps are done and the proof is good enough.
 */
import { and, desc, eq } from 'drizzle-orm';
import type { Lesson } from '@/content/lesson/schema';
import { lessons, lessonVersions, progress, proofs, user } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { storage } from '@/lib/storage';
import { initialStatus, needsFile, type ProofProblem, type ProofStatus, reviewProblem } from './proof-rules';

export interface SubmitInput {
  readonly lessonId: string;
  readonly lesson: Lesson;
  readonly note?: string;
  readonly file?: { readonly bytes: Uint8Array; readonly mime: string; readonly filename: string };
}

export interface SubmitResult {
  readonly ok: boolean;
  readonly status?: ProofStatus;
  readonly problem?: ProofProblem;
  readonly reason?: string;
  /** True when this submission is what finished the lesson. */
  readonly completedLesson?: boolean;
}

/** A link proof counts as answered when it is https and answers a HEAD request. */
async function linkAnswers(note: string | undefined): Promise<boolean> {
  if (!note) return false;
  let url: URL;
  try {
    url = new URL(note.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function submitProof(actor: Actor | null, input: SubmitInput): Promise<SubmitResult> {
  if (!actor || !can(actor, 'proof:submit')) return { ok: false, reason: 'sign in to submit a proof' };

  const proof = input.lesson.prove;
  const fileKind = needsFile(proof.kind);
  if (fileKind && !input.file)
    return { ok: false, problem: 'file-missing', reason: 'this proof needs a file' };
  if (!fileKind && !input.note?.trim()) return { ok: false, reason: 'this proof needs a written answer' };

  const verdict = initialStatus(proof, {
    file: input.file
      ? { bytes: input.file.bytes.byteLength, mime: input.file.mime, filename: input.file.filename }
      : null,
    ...(proof.kind === 'link' ? { linkAnswers: await linkAnswers(input.note) } : {}),
  });

  // A refused file never reaches the disk: type and size are decided first.
  const stored =
    input.file && verdict.status !== 'redo'
      ? await storage.put({ bytes: input.file.bytes, mime: input.file.mime, filename: input.file.filename })
      : null;

  // What the row pointed at before this submission, so the file it replaces can be
  // removed instead of left on disk with nothing pointing to it.
  const previous = await db
    .select({ filePath: proofs.filePath })
    .from(proofs)
    .where(and(eq(proofs.userId, actor.id), eq(proofs.lessonId, input.lessonId)))
    .limit(1);
  const previousPath = previous[0]?.filePath ?? null;

  const values = {
    userId: actor.id,
    lessonId: input.lessonId,
    kind: proof.kind,
    payload: { note: input.note ?? null },
    filePath: stored?.path ?? null,
    fileBytes: stored?.bytes ?? null,
    fileMime: stored?.mime ?? null,
    status: verdict.status,
    feedback: verdict.reason ?? null,
    updatedAt: new Date(),
  };

  await db
    .insert(proofs)
    .values(values)
    .onConflictDoUpdate({
      target: [proofs.userId, proofs.lessonId],
      set: {
        kind: values.kind,
        payload: values.payload,
        filePath: values.filePath,
        fileBytes: values.fileBytes,
        fileMime: values.fileMime,
        status: values.status,
        feedback: values.feedback,
        updatedAt: values.updatedAt,
      },
    });

  // The row is written first: if the delete fails, the worst case is a stray file, never
  // a row pointing at bytes that are already gone.
  if (previousPath && previousPath !== values.filePath) await storage.delete(previousPath);

  const completedLesson = await maybeCompleteLesson(actor.id, input.lessonId, input.lesson, verdict.status);
  return {
    ok: true,
    status: verdict.status,
    ...(verdict.problem ? { problem: verdict.problem } : {}),
    ...(verdict.reason ? { reason: verdict.reason } : {}),
    completedLesson,
  };
}

/**
 * A lesson is finished when every step is done and the proof is good enough - `auto_ok`
 * or `accepted`, never `submitted` and never `needs_review`. Two facts, one row each,
 * and neither can stand in for the other.
 */
export async function maybeCompleteLesson(
  userId: string,
  lessonId: string,
  lesson: Lesson,
  proofStatus: ProofStatus,
): Promise<boolean> {
  if (proofStatus !== 'auto_ok' && proofStatus !== 'accepted') return false;

  const rows = await db
    .select({ stepsDone: progress.stepsDone, state: progress.state })
    .from(progress)
    .where(and(eq(progress.userId, userId), eq(progress.lessonId, lessonId)))
    .limit(1);
  const row = rows[0];
  if (!row) return false;

  const stepIds = lesson.do.steps.map((step) => step.id).filter((id): id is string => Boolean(id));
  const allDone = stepIds.length > 0 && stepIds.every((id) => row.stepsDone.includes(id));
  if (!allDone || row.state === 'completed') return false;

  await db
    .update(progress)
    .set({ state: 'completed', completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(progress.userId, userId), eq(progress.lessonId, lessonId)));
  return true;
}

export interface ProofView {
  readonly status: ProofStatus;
  readonly feedback: string | null;
  readonly submittedAt: Date;
}

export async function getProof(actor: Actor | null, lessonId: string): Promise<ProofView | null> {
  if (!actor || !can(actor, 'proof:submit')) return null;
  const rows = await db
    .select({ status: proofs.status, feedback: proofs.feedback, submittedAt: proofs.updatedAt })
    .from(proofs)
    .where(and(eq(proofs.userId, actor.id), eq(proofs.lessonId, lessonId)))
    .limit(1);
  const row = rows[0];
  return row ? { status: row.status, feedback: row.feedback, submittedAt: row.submittedAt } : null;
}

/** For the reviewer queue, which is the next piece. */
export async function listPendingProofs(actor: Actor | null) {
  if (!actor || !can(actor, 'proof:review')) return [];
  return db
    .select({
      id: proofs.id,
      lessonId: proofs.lessonId,
      lessonTitle: lessons.title,
      kind: proofs.kind,
      userId: proofs.userId,
      submittedAt: proofs.updatedAt,
    })
    .from(proofs)
    .innerJoin(lessons, eq(lessons.id, proofs.lessonId))
    .where(eq(proofs.status, 'needs_review'));
}

/**
 * Finish the lesson if both halves hold: every step done, and a proof that is auto_ok
 * or accepted. Two doors lead here - a reviewer accepts, or the learner ticks the last
 * step - and they ask the same question through this one function, because a rule
 * enforced at one door and not the other is a lesson a learner can finish and never see
 * marked finished.
 */
export async function completeIfEarned(
  userId: string,
  lessonId: string,
  proofStatus: ProofStatus,
): Promise<boolean> {
  const versionRows = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const content = versionRows[0]?.content as Lesson | undefined;
  if (!content) return false;
  return maybeCompleteLesson(userId, lessonId, content, proofStatus);
}

export interface ProofForReview {
  readonly id: string;
  readonly status: ProofStatus;
  readonly kind: string;
  readonly note: string | null;
  readonly lessonTitle: string;
  readonly lessonSlug: string;
  readonly learner: string;
  readonly fileName: string | null;
  readonly fileBytes: number | null;
  readonly submittedAt: Date;
  readonly feedback: string | null;
}

export async function getProofForReview(actor: Actor | null, id: string): Promise<ProofForReview | null> {
  if (!actor || !can(actor, 'proof:review')) return null;
  const rows = await db
    .select({
      id: proofs.id,
      status: proofs.status,
      kind: proofs.kind,
      payload: proofs.payload,
      lessonTitle: lessons.title,
      lessonSlug: lessons.slug,
      learner: user.email,
      filePath: proofs.filePath,
      fileBytes: proofs.fileBytes,
      submittedAt: proofs.updatedAt,
      feedback: proofs.feedback,
    })
    .from(proofs)
    .innerJoin(lessons, eq(lessons.id, proofs.lessonId))
    .innerJoin(user, eq(user.id, proofs.userId))
    .where(eq(proofs.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const note = (row.payload as { note?: string | null } | null)?.note ?? null;
  return {
    id: row.id,
    status: row.status,
    kind: row.kind,
    note,
    lessonTitle: row.lessonTitle,
    lessonSlug: row.lessonSlug,
    learner: row.learner,
    fileName: row.filePath,
    fileBytes: row.fileBytes,
    submittedAt: row.submittedAt,
    feedback: row.feedback,
  };
}

/** The stored bytes, for a reviewer or for the learner who sent them. */
export async function readProofFile(
  actor: Actor | null,
  id: string,
): Promise<{ bytes: Uint8Array; mime: string; name: string } | null> {
  if (!actor) return null;
  const rows = await db
    .select({ userId: proofs.userId, filePath: proofs.filePath, fileMime: proofs.fileMime })
    .from(proofs)
    .where(eq(proofs.id, id))
    .limit(1);
  const row = rows[0];
  if (!row?.filePath) return null;
  if (row.userId !== actor.id && !can(actor, 'proof:review')) return null;
  return {
    bytes: await storage.get(row.filePath),
    mime: row.fileMime ?? 'application/octet-stream',
    name: row.filePath,
  };
}

export interface ReviewResult {
  readonly ok: boolean;
  readonly reason?: string;
}

/**
 * A person's decision, which is the only thing that produces `accepted`.
 *
 * A redo must say why: a learner told "again" with no reason comes back with the same
 * proof. An accept finishes the lesson if the learner's steps are done, which is the
 * other half of the completion rule.
 */
export async function reviewProof(
  actor: Actor | null,
  id: string,
  decision: 'accept' | 'redo',
  feedback: string,
): Promise<ReviewResult> {
  if (!actor || !can(actor, 'proof:review')) return { ok: false, reason: 'not yours to review' };
  if (reviewProblem(decision, feedback)) return { ok: false, reason: 'a redo needs a reason' };

  const rows = await db
    .select({ lessonId: proofs.lessonId, userId: proofs.userId })
    .from(proofs)
    .where(eq(proofs.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'no such proof' };

  const status: ProofStatus = decision === 'accept' ? 'accepted' : 'redo';
  await db
    .update(proofs)
    .set({ status, reviewerId: actor.id, feedback: feedback.trim() || null, updatedAt: new Date() })
    .where(eq(proofs.id, id));

  if (decision === 'accept') await completeIfEarned(row.userId, row.lessonId, status);

  return { ok: true };
}
