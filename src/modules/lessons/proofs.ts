/**
 * Submitting a proof, and the one place a proof's status changes without a person.
 *
 * The mechanical decision is in proof-rules.ts, which has no database and no network.
 * This file does the parts that need one: storing the file, writing the row, and
 * finishing the lesson when the steps are done and the proof is good enough.
 */
import { and, eq } from 'drizzle-orm';
import type { Lesson } from '@/content/lesson/schema';
import { lessons, progress, proofs } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { storage } from '@/lib/storage';
import { initialStatus, needsFile, type ProofProblem, type ProofStatus } from './proof-rules';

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

  const completedLesson = await maybeCompleteLesson(actor, input.lessonId, input.lesson, verdict.status);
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
  actor: Actor,
  lessonId: string,
  lesson: Lesson,
  proofStatus: ProofStatus,
): Promise<boolean> {
  if (proofStatus !== 'auto_ok' && proofStatus !== 'accepted') return false;

  const rows = await db
    .select({ stepsDone: progress.stepsDone, state: progress.state })
    .from(progress)
    .where(and(eq(progress.userId, actor.id), eq(progress.lessonId, lessonId)))
    .limit(1);
  const row = rows[0];
  if (!row) return false;

  const stepIds = lesson.do.steps.map((step) => step.id).filter((id): id is string => Boolean(id));
  const allDone = stepIds.length > 0 && stepIds.every((id) => row.stepsDone.includes(id));
  if (!allDone || row.state === 'completed') return false;

  await db
    .update(progress)
    .set({ state: 'completed', completedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(progress.userId, actor.id), eq(progress.lessonId, lessonId)));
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
