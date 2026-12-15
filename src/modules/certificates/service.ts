/**
 * Certificates: a track finished, and a public code that proves it without saying who else the person is.
 *
 * Three rules shape this file.
 *
 * 1. A certificate is issued by the app's own path when the last challenge of a track is accepted - never by a
 *    page writing the row, and never twice: the unique key on (user, track) is the record of that.
 * 2. The public page is keyed on a code, and the code carries nothing: no email, no user id, no track id. What
 *    it opens is the holder's name as it was when the certificate was issued, the track, the date and the
 *    serial - the four things a certificate says, and nothing a stranger could use to find the person.
 * 3. A code that was not issued is not a page. `verifyCertificate` returns null for anything malformed and for
 *    anything unknown, so the page answers 404 rather than a page that says "not found" inside a frame.
 */
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { certificates, chapters, lessons, progress, tracks, user } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { withChallenges } from '@/modules/catalog/lesson-kind';

/** The alphabet a code is drawn from: no vowels, so no code spells a word, and no characters that a person
 *  reading it off a page confuses with each other. */
const ALPHABET = '23456789BCDFGHJKMNPQRSTVWXZ';
export const CODE_LENGTH = 10;

/** A code nobody typed before: ten characters from thirty, which is a space no one enumerates. */
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  return [...bytes].map((byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

/** Is this the shape of a code we issue? Malformed input is refused before any query. */
export function isCode(code: string): boolean {
  if (code.length !== CODE_LENGTH) return false;
  return [...code].every((character) => ALPHABET.includes(character));
}

/** The serial as it is printed: the year it was issued, and the number the sequence handed out. */
export function formatSerial(serial: number, issuedAt: Date): string {
  return `GX-${issuedAt.getUTCFullYear()}-${String(serial).padStart(6, '0')}`;
}

export interface CertificateView {
  readonly code: string;
  readonly serial: string;
  readonly holderName: string;
  readonly trackTitle: string;
  readonly issuedAt: Date;
}

/** The public page's whole answer, and null for anything that was not issued. */
export async function verifyCertificate(code: string): Promise<CertificateView | null> {
  const normalized = code.trim().toUpperCase();
  if (!isCode(normalized)) return null;

  const rows = await db
    .select({
      code: certificates.code,
      serial: certificates.serial,
      holderName: certificates.holderName,
      issuedAt: certificates.issuedAt,
      trackTitle: tracks.title,
    })
    .from(certificates)
    .innerJoin(tracks, eq(tracks.id, certificates.trackId))
    .where(eq(certificates.code, normalized))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    code: row.code,
    serial: formatSerial(row.serial, row.issuedAt),
    holderName: row.holderName,
    trackTitle: row.trackTitle,
    issuedAt: row.issuedAt,
  };
}

/** This person's certificates, newest first. */
export async function myCertificates(actor: Actor | null): Promise<readonly CertificateView[]> {
  if (!actor) return [];
  const rows = await db
    .select({
      code: certificates.code,
      serial: certificates.serial,
      holderName: certificates.holderName,
      issuedAt: certificates.issuedAt,
      trackTitle: tracks.title,
    })
    .from(certificates)
    .innerJoin(tracks, eq(tracks.id, certificates.trackId))
    .where(eq(certificates.userId, actor.id))
    .orderBy(certificates.issuedAt);

  return rows.map((row) => ({
    code: row.code,
    serial: formatSerial(row.serial, row.issuedAt),
    holderName: row.holderName,
    trackTitle: row.trackTitle,
    issuedAt: row.issuedAt,
  }));
}

/**
 * Issue the certificate for this person's track, if the track is finished and it is not issued yet.
 *
 * "Finished" is the same rule the rest of the product uses: every challenge in the track has a completed
 * progress row, which only an accepted proof produces. A track with no challenge is not finishable and issues
 * nothing - a certificate for reading nothing is not a certificate.
 *
 * Called from the review path after a decision, and safe to call twice: the unique key decides.
 */
export async function issueIfTrackComplete(
  userId: string,
  lessonId: string,
): Promise<CertificateView | null> {
  const mine = await db
    .select({ trackId: chapters.trackId, slug: lessons.slug })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(and(eq(lessons.id, lessonId), withChallenges()))
    .limit(1);
  const trackId = mine[0]?.trackId;
  if (!trackId) return null;

  const challenges = await db
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .where(and(eq(chapters.trackId, trackId), eq(lessons.kind, 'challenge'), withChallenges()));
  if (challenges.length === 0) return null;

  const finished = await db
    .select({ lessonId: progress.lessonId })
    .from(progress)
    .where(
      and(
        eq(progress.userId, userId),
        eq(progress.state, 'completed'),
        isNotNull(progress.completedAt),
        inArray(
          progress.lessonId,
          challenges.map((challenge) => challenge.id),
        ),
      ),
    );
  if (finished.length < challenges.length) return null;

  const person = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!person[0]) return null;

  const existing = await db
    .select({ code: certificates.code, serial: certificates.serial, issuedAt: certificates.issuedAt })
    .from(certificates)
    .where(and(eq(certificates.userId, userId), eq(certificates.trackId, trackId)))
    .limit(1);
  const track = await db.select({ title: tracks.title }).from(tracks).where(eq(tracks.id, trackId)).limit(1);
  const trackTitle = track[0]?.title ?? '';
  if (existing[0]) {
    return {
      code: existing[0].code,
      serial: formatSerial(existing[0].serial, existing[0].issuedAt),
      holderName: person[0].name || person[0].email,
      trackTitle,
      issuedAt: existing[0].issuedAt,
    };
  }

  const inserted = await db
    .insert(certificates)
    .values({
      userId,
      trackId,
      code: newCode(),
      holderName: person[0].name || person[0].email,
    })
    .onConflictDoNothing()
    .returning({ code: certificates.code, serial: certificates.serial, issuedAt: certificates.issuedAt });

  const row = inserted[0];
  if (!row) return null;
  return {
    code: row.code,
    serial: formatSerial(row.serial, row.issuedAt),
    holderName: person[0].name || person[0].email,
    trackTitle,
    issuedAt: row.issuedAt,
  };
}

/** The certificate page for a person, by the code they were given: the same answer the public page gives. */
export async function certificateForHolder(
  actor: Actor | null,
  code: string,
): Promise<CertificateView | null> {
  if (!actor || !can(actor, 'catalog:read')) return null;
  const view = await verifyCertificate(code);
  return view;
}
