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
import { issueIfTrackComplete } from '@/modules/certificates/service';
import {
  initialStatus,
  needsFile,
  type ProofProblem,
  type ProofStatus,
  reviewProblem,
  validMissingCriteria,
} from './proof-rules';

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

  const completedLesson = await syncCompletion(actor.id, input.lessonId, verdict.status);
  return {
    ok: true,
    status: verdict.status,
    ...(verdict.problem ? { problem: verdict.problem } : {}),
    ...(verdict.reason ? { reason: verdict.reason } : {}),
    completedLesson,
  };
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
 * Make the lesson's state follow the two facts it is made of: every step done, and a
 * proof that is auto_ok or accepted. Both directions, not only the happy one.
 *
 * This is why the state is derived rather than kept. A lesson that was finished because
 * a proof was accepted is no longer finished once that proof is replaced and sent back
 * for review - the work is in question again, and a badge that stays says otherwise. The
 * same function runs from all three doors: a tick, a submission, a review decision.
 */
export async function syncCompletion(
  userId: string,
  lessonId: string,
  proofStatus: ProofStatus | null,
): Promise<boolean> {
  const versionRows = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const content = versionRows[0]?.content as Lesson | undefined;
  if (!content) return false;

  const rows = await db
    .select({ stepsDone: progress.stepsDone, state: progress.state })
    .from(progress)
    .where(and(eq(progress.userId, userId), eq(progress.lessonId, lessonId)))
    .limit(1);
  // A person can send a proof before they have ticked anything, and a challenge has nothing to tick at all, so
  // the row is created here when it is missing rather than refusing to derive a state for someone who has
  // plainly done the work.
  const row = rows[0] ?? { stepsDone: [] as string[], state: 'in_progress' as const };
  if (!rows[0]) {
    await db.insert(progress).values({ userId, lessonId }).onConflictDoNothing();
  }

  // A challenge has no tickable steps on its page: its work is the task itself, so its proof is the whole of
  // the rule. Requiring steps there made completion unreachable - nothing could ever tick them - and a track
  // whose chapter ends in a task could therefore never be finished.
  const stepIds = content.do.steps.map((step) => step.id).filter((id): id is string => Boolean(id));
  const stepsAllDone =
    content.kind === 'challenge'
      ? true
      : stepIds.length > 0 && stepIds.every((id) => row.stepsDone.includes(id));
  const proofGood = proofStatus === 'auto_ok' || proofStatus === 'accepted';
  const earned = stepsAllDone && proofGood;

  if (earned === (row.state === 'completed')) return earned;

  await db
    .update(progress)
    .set({
      state: earned ? 'completed' : 'in_progress',
      completedAt: earned ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(and(eq(progress.userId, userId), eq(progress.lessonId, lessonId)));
  return earned;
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
  /** The lesson's own criteria, which are the only things a reviewer may mark missing. */
  readonly checklist: readonly string[];
  readonly missing: readonly string[];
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
      missing: proofs.missingCriteria,
      lessonId: proofs.lessonId,
    })
    .from(proofs)
    .innerJoin(lessons, eq(lessons.id, proofs.lessonId))
    .innerJoin(user, eq(user.id, proofs.userId))
    .where(eq(proofs.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  const note = (row.payload as { note?: string | null } | null)?.note ?? null;
  const versionRows = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, row.lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const content = versionRows[0]?.content as Lesson | undefined;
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
    checklist: content?.prove.checklist ?? [],
    missing: (row.missing as string[] | null) ?? [],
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
  /** The lesson the proof belongs to, so the caller can refresh that learner's page. */
  readonly lessonSlug?: string;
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
  missing: readonly string[] = [],
): Promise<ReviewResult> {
  if (!actor || !can(actor, 'proof:review')) return { ok: false, reason: 'not yours to review' };
  if (reviewProblem(decision, feedback)) return { ok: false, reason: 'a redo needs a reason' };

  const rows = await db
    .select({ lessonId: proofs.lessonId, userId: proofs.userId, lessonSlug: lessons.slug })
    .from(proofs)
    .innerJoin(lessons, eq(lessons.id, proofs.lessonId))
    .where(eq(proofs.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'no such proof' };

  // The criteria are checked against the lesson the proof belongs to, not against what
  // the form sent: a crafted request cannot put a sentence into a learner's page that the
  // lesson never carried.
  const versionRows = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, row.lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const lesson = versionRows[0]?.content as Lesson | undefined;
  const criteria = decision === 'redo' && lesson ? validMissingCriteria(lesson.prove.checklist, missing) : [];

  const status: ProofStatus = decision === 'accept' ? 'accepted' : 'redo';
  await db
    .update(proofs)
    .set({
      status,
      reviewerId: actor.id,
      feedback: feedback.trim() || null,
      missingCriteria: criteria,
      updatedAt: new Date(),
    })
    .where(eq(proofs.id, id));

  await syncCompletion(row.userId, row.lessonId, status);

  // An accepted proof can finish a track. The certificate is issued here, by the path that made the fact true,
  // rather than by a page that notices later: a learner who finished should not have to visit a screen for the
  // record to exist.
  if (status === 'accepted') await issueIfTrackComplete(row.userId, row.lessonId);

  return { ok: true, lessonSlug: row.lessonSlug };
}

/** The criteria a reviewer marked missing, for the learner's page. */
export async function getMissingCriteria(actor: Actor | null, lessonId: string): Promise<readonly string[]> {
  if (!actor) return [];
  const rows = await db
    .select({ missing: proofs.missingCriteria })
    .from(proofs)
    .where(and(eq(proofs.userId, actor.id), eq(proofs.lessonId, lessonId)))
    .limit(1);
  return (rows[0]?.missing as string[] | null) ?? [];
}

export interface MyProof {
  readonly lessonSlug: string;
  readonly lessonTitle: string;
  readonly status: ProofStatus;
  readonly feedback: string | null;
  readonly missing: readonly string[];
  readonly updatedAt: Date;
}

/** A person's own proofs, newest first: what they sent, what came back, and why. */
export async function listMyProofs(actor: Actor | null): Promise<readonly MyProof[]> {
  if (!actor || !can(actor, 'proof:submit')) return [];
  const rows = await db
    .select({
      lessonSlug: lessons.slug,
      lessonTitle: lessons.title,
      status: proofs.status,
      feedback: proofs.feedback,
      missing: proofs.missingCriteria,
      updatedAt: proofs.updatedAt,
    })
    .from(proofs)
    .innerJoin(lessons, eq(lessons.id, proofs.lessonId))
    .where(eq(proofs.userId, actor.id))
    .orderBy(desc(proofs.updatedAt));
  return rows.map((row) => ({
    lessonSlug: row.lessonSlug,
    lessonTitle: row.lessonTitle,
    status: row.status,
    feedback: row.feedback,
    missing: (row.missing as string[] | null) ?? [],
    updatedAt: row.updatedAt,
  }));
}
