/**
 * Track reviews: what a person says about a whole path, once.
 *
 * The stars follow the same rule as a lesson's - `MIN_VOTES` from `ratings.ts`, reused rather than copied, so
 * the two cannot drift - and the words are shown immediately: a review is a person's experience in their own
 * sentences, and hiding one sentence until five people agree would be hiding the only review there is.
 *
 * One review per person per track: the unique index is the rule and `writeReview` upserts, so changing your
 * mind corrects your review instead of stacking a second one.
 */
import { and, desc, eq } from 'drizzle-orm';
import { trackReviews, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import type { Actor } from '@/lib/policy';
import { MIN_VOTES } from './ratings';

export const REVIEW_MIN = 20;
export const REVIEW_MAX = 600;

export type ReviewRefusal = 'not-signed-in' | 'stars-range' | 'body-short' | 'body-long' | 'track-missing';

/** Why a review cannot be saved, or null when it can. Pure. */
export function reviewRefusal(input: {
  readonly signedIn: boolean;
  readonly stars: number;
  readonly body: string;
}): ReviewRefusal | null {
  if (!input.signedIn) return 'not-signed-in';
  if (!Number.isInteger(input.stars) || input.stars < 1 || input.stars > 5) return 'stars-range';
  const length = input.body.trim().length;
  if (length < REVIEW_MIN) return 'body-short';
  if (length > REVIEW_MAX) return 'body-long';
  return null;
}

export interface ReviewView {
  readonly id: string;
  readonly stars: number;
  readonly body: string;
  readonly mine: boolean;
  readonly createdAt: Date;
}

export interface TrackReviewSummary {
  readonly count: number;
  /** Null under `MIN_VOTES`, for the same reason a lesson's is: an average of two is one person's mood. */
  readonly averageStars: number | null;
}

export function reviewSummary(rows: readonly { readonly stars: number }[]): TrackReviewSummary {
  const count = rows.length;
  if (count < MIN_VOTES) return { count, averageStars: null };
  const total = rows.reduce((sum, row) => sum + row.stars, 0);
  return { count, averageStars: Math.round((total / count) * 10) / 10 };
}

export async function listReviews(
  trackId: string,
  actor: Actor | null,
): Promise<{ readonly reviews: readonly ReviewView[]; readonly summary: TrackReviewSummary }> {
  const rows = await db
    .select({
      id: trackReviews.id,
      userId: trackReviews.userId,
      stars: trackReviews.stars,
      body: trackReviews.body,
      createdAt: trackReviews.createdAt,
    })
    .from(trackReviews)
    .where(eq(trackReviews.trackId, trackId))
    .orderBy(desc(trackReviews.createdAt));
  return {
    reviews: rows.map((row) => ({
      id: row.id,
      stars: row.stars,
      body: row.body,
      mine: row.userId === actor?.id,
      createdAt: row.createdAt,
    })),
    summary: reviewSummary(rows),
  };
}

/** Write or correct this person's review of one track, named by its slug. */
export async function writeReview(
  actor: Actor | null,
  slug: string,
  input: { readonly stars: number; readonly body: string },
): Promise<{ readonly ok: true } | { readonly ok: false; readonly reason: ReviewRefusal }> {
  const refused = reviewRefusal({ signedIn: actor !== null, stars: input.stars, body: input.body });
  if (refused) return { ok: false, reason: refused };
  if (!actor) return { ok: false, reason: 'not-signed-in' };

  const rows = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.slug, slug)).limit(1);
  const track = rows[0];
  if (!track) return { ok: false, reason: 'track-missing' };

  await db
    .insert(trackReviews)
    .values({ trackId: track.id, userId: actor.id, stars: input.stars, body: input.body.trim() })
    .onConflictDoUpdate({
      target: [trackReviews.trackId, trackReviews.userId],
      set: { stars: input.stars, body: input.body.trim() },
    });
  return { ok: true };
}

/** The reviews of one track, named by slug: what the catalogue has to hand. */
export async function reviewsBySlug(
  slug: string,
  actor: Actor | null,
): Promise<{ readonly reviews: readonly ReviewView[]; readonly summary: TrackReviewSummary }> {
  const rows = await db.select({ id: tracks.id }).from(tracks).where(eq(tracks.slug, slug)).limit(1);
  if (!rows[0]) return { reviews: [], summary: { count: 0, averageStars: null } };
  return listReviews(rows[0].id, actor);
}

/** This person's own review, so the form shows what they said rather than pretending they never spoke. */
export async function myReview(trackId: string, userId: string): Promise<ReviewView | null> {
  const rows = await db
    .select({
      id: trackReviews.id,
      stars: trackReviews.stars,
      body: trackReviews.body,
      createdAt: trackReviews.createdAt,
    })
    .from(trackReviews)
    .where(and(eq(trackReviews.trackId, trackId), eq(trackReviews.userId, userId)))
    .limit(1);
  const row = rows[0];
  return row ? { ...row, mine: true } : null;
}
