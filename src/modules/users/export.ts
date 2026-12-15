/**
 * Everything we hold about one person, in one file, in their own hands.
 *
 * The rule this file exists for: a person may take their data out without asking us, and the file says what it is
 * so that a year later nobody has to guess. Two limits are deliberate.
 *
 * - It is their data, not other people's. A review carries the words they wrote and not who else reviewed the
 *   track; a proof carries their own submission and the reviewer's note, because that note is part of what they
 *   were told.
 * - It is a snapshot, not a backup. Nothing here restores into the product, and the file names its own shape and
 *   the moment it was taken so an old file cannot be mistaken for a current one.
 */
import { eq } from 'drizzle-orm';
import { certificates, progress, proofs, trackReviews, user } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

export const EXPORT_VERSION = 1;

export interface ExportFile {
  readonly format: 'gexo-academy-export';
  readonly version: number;
  readonly takenAt: string;
  readonly person: { readonly name: string; readonly email: string };
  readonly progress: readonly {
    readonly lessonId: string;
    readonly state: string;
    readonly stepsDone: readonly string[];
    readonly completedAt: string | null;
  }[];
  readonly proofs: readonly {
    readonly lessonId: string;
    readonly kind: string;
    readonly status: string;
    readonly payload: unknown;
    readonly feedback: string | null;
    readonly submittedAt: string;
  }[];
  readonly certificates: readonly {
    readonly trackId: string;
    readonly serial: number;
    readonly code: string;
    readonly holderName: string;
    readonly issuedAt: string;
  }[];
  readonly reviews: readonly { readonly trackId: string; readonly stars: number; readonly body: string }[];
}

/** The file, built from the person's own rows and nothing else. */
export async function buildExport(actor: Actor | null, takenAt = new Date()): Promise<ExportFile | null> {
  if (!actor || !can(actor, 'progress:update')) return null;

  const person = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, actor.id))
    .limit(1);
  if (!person[0]) return null;

  const [myProgress, myProofs, myCertificates, myReviews] = await Promise.all([
    db
      .select({
        lessonId: progress.lessonId,
        state: progress.state,
        stepsDone: progress.stepsDone,
        completedAt: progress.completedAt,
      })
      .from(progress)
      .where(eq(progress.userId, actor.id)),
    db
      .select({
        lessonId: proofs.lessonId,
        kind: proofs.kind,
        status: proofs.status,
        payload: proofs.payload,
        feedback: proofs.feedback,
        submittedAt: proofs.updatedAt,
      })
      .from(proofs)
      .where(eq(proofs.userId, actor.id)),
    db
      .select({
        trackId: certificates.trackId,
        serial: certificates.serial,
        code: certificates.code,
        holderName: certificates.holderName,
        issuedAt: certificates.issuedAt,
      })
      .from(certificates)
      .where(eq(certificates.userId, actor.id)),
    db
      .select({ trackId: trackReviews.trackId, stars: trackReviews.stars, body: trackReviews.body })
      .from(trackReviews)
      .where(eq(trackReviews.userId, actor.id)),
  ]);

  return {
    format: 'gexo-academy-export',
    version: EXPORT_VERSION,
    takenAt: takenAt.toISOString(),
    person: { name: person[0].name, email: person[0].email },
    progress: myProgress.map((row) => ({
      lessonId: row.lessonId,
      state: row.state,
      stepsDone: row.stepsDone,
      completedAt: row.completedAt?.toISOString() ?? null,
    })),
    proofs: myProofs.map((row) => ({
      lessonId: row.lessonId,
      kind: row.kind,
      status: row.status,
      payload: row.payload,
      feedback: row.feedback,
      submittedAt: row.submittedAt.toISOString(),
    })),
    certificates: myCertificates.map((row) => ({
      trackId: row.trackId,
      serial: row.serial,
      code: row.code,
      holderName: row.holderName,
      issuedAt: row.issuedAt.toISOString(),
    })),
    reviews: myReviews.map((row) => ({ trackId: row.trackId, stars: row.stars, body: row.body })),
  };
}

/** The file's name: dated, so two downloads do not overwrite each other. */
export function exportFileName(takenAt: Date): string {
  return `gexo-academy-${takenAt.toISOString().slice(0, 10)}.json`;
}
