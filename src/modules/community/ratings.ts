/**
 * Lesson ratings: the stars, whether it helped, and where people got stuck.
 *
 * Ref 10's phase 6, with its own acceptance rule: «لا نجوم عامة تحت الحد الأدنى للأصوات» - no public star
 * rating until enough people have voted. That is not a display preference, it is the difference between an
 * average that means something and one that is one person's mood wearing a number. The rule is pure
 * (`ratingSummary`) so the threshold can be tested at, below and above itself without a database.
 *
 * One rating per person per lesson: the table's unique index is the rule, and `rateLesson` upserts, so a
 * person who changes their mind corrects their rating instead of voting twice.
 */
import { and, desc, eq } from 'drizzle-orm';
import { lessonRatings, lessons, lessonVersions } from '@/db/schema';
import { db } from '@/lib/db';
import type { Actor } from '@/lib/policy';
import { withChallenges } from '@/modules/catalog/lesson-kind';

/** How many ratings a lesson needs before its average is shown to anyone.
 *
 *  Five, and the number is a judgement, not a measurement: below five one person's opinion is a quarter of
 *  the number, and a lesson with two ratings would show «٤٫٥» to every visitor as if it were the verdict of
 *  its readers. Five is the smallest count where no single rating can move the average by more than ten
 *  points, which is the point where the number stops being about one person. */
export const MIN_VOTES = 5;

export interface RatingRow {
  readonly stars: number;
  readonly useful: boolean;
  readonly stuckStepId: string | null;
}

export interface RatingSummary {
  readonly count: number;
  /** Null until `MIN_VOTES` ratings exist. The page prints «لا نجوم بعد» instead of a number. */
  readonly averageStars: number | null;
  /** The share who said it helped, as a whole percent, or null under the same threshold. */
  readonly usefulPercent: number | null;
  /** The step most people named as the one they got stuck on, or null when nobody has or the count is
   *  under the threshold - one person's stumble is not a pattern. */
  readonly stuckStepId: string | null;
}

export function ratingSummary(rows: readonly RatingRow[], minimum = MIN_VOTES): RatingSummary {
  const count = rows.length;
  if (count < minimum) {
    return { count, averageStars: null, usefulPercent: null, stuckStepId: null };
  }
  const total = rows.reduce((sum, row) => sum + row.stars, 0);
  const useful = rows.filter((row) => row.useful).length;
  const stuck = new Map<string, number>();
  for (const row of rows) {
    if (row.stuckStepId) stuck.set(row.stuckStepId, (stuck.get(row.stuckStepId) ?? 0) + 1);
  }
  let stuckStepId: string | null = null;
  let best = 0;
  for (const [stepId, times] of stuck) {
    if (times > best) {
      best = times;
      stuckStepId = stepId;
    }
  }
  return {
    count,
    // One decimal place: a star rating printed as 4.3333333 is a number pretending to be precise.
    averageStars: Math.round((total / count) * 10) / 10,
    usefulPercent: Math.round((useful / count) * 100),
    stuckStepId,
  };
}

/** Why a rating cannot be saved, or null when it can. Pure. */
export function ratingRefusal(input: {
  readonly stars: number;
  readonly signedIn: boolean;
}): 'not-signed-in' | 'stars-range' | null {
  if (!input.signedIn) return 'not-signed-in';
  if (!Number.isInteger(input.stars) || input.stars < 1 || input.stars > 5) return 'stars-range';
  return null;
}

export async function listRatings(lessonId: string): Promise<readonly RatingRow[]> {
  return db
    .select({
      stars: lessonRatings.stars,
      useful: lessonRatings.useful,
      stuckStepId: lessonRatings.stuckStepId,
    })
    .from(lessonRatings)
    .where(eq(lessonRatings.lessonId, lessonId));
}

/** This person's own rating, so the form can show what they said rather than pretending they never spoke. */
export async function myRating(lessonId: string, userId: string): Promise<RatingRow | null> {
  const rows = await db
    .select({
      stars: lessonRatings.stars,
      useful: lessonRatings.useful,
      stuckStepId: lessonRatings.stuckStepId,
    })
    .from(lessonRatings)
    .where(and(eq(lessonRatings.lessonId, lessonId), eq(lessonRatings.userId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

/** Save or correct one person's rating. The unique index is the rule, so this upserts on it. */
export async function rateLesson(
  actor: Actor | null,
  lessonId: string,
  input: { readonly stars: number; readonly useful: boolean; readonly stuckStepId?: string | null },
): Promise<{ readonly ok: true } | { readonly ok: false; readonly reason: string }> {
  const refused = ratingRefusal({ stars: input.stars, signedIn: actor !== null });
  if (refused) return { ok: false, reason: refused };
  if (!actor) return { ok: false, reason: 'not-signed-in' };
  await db
    .insert(lessonRatings)
    .values({
      lessonId,
      userId: actor.id,
      stars: input.stars,
      useful: input.useful,
      stuckStepId: input.stuckStepId ?? null,
    })
    .onConflictDoUpdate({
      target: [lessonRatings.lessonId, lessonRatings.userId],
      set: { stars: input.stars, useful: input.useful, stuckStepId: input.stuckStepId ?? null },
    });
  return { ok: true };
}

export interface StuckCount {
  readonly lessonId: string;
  readonly stepId: string;
  readonly count: number;
}

/** Where people got stuck, per lesson and step, most-named first.
 *
 *  Pure, and deliberately without the star threshold: a rating's *stars* are a public claim that needs enough
 *  votes to mean anything, but a named step is a work order for the person who wrote the lesson - one reader
 *  saying «تعرّضت هنا» is a lead, not a verdict, and hiding it would be hiding the only signal an author
 *  gets. Ties are broken by step id so two runs print the same order. */
export function stuckCounts(
  rows: readonly { readonly lessonId: string; readonly stuckStepId: string | null }[],
): readonly StuckCount[] {
  const counts = new Map<string, StuckCount>();
  for (const row of rows) {
    if (!row.stuckStepId) continue;
    const key = `${row.lessonId}:${row.stuckStepId}`;
    const existing = counts.get(key);
    counts.set(key, {
      lessonId: row.lessonId,
      stepId: row.stuckStepId,
      count: (existing?.count ?? 0) + 1,
    });
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.stepId.localeCompare(b.stepId));
}

export interface StuckReportRow {
  readonly lessonSlug: string;
  readonly lessonTitle: string;
  readonly stepId: string;
  /** The step's position in the lesson's latest version, or null when the step no longer exists. */
  readonly stepNumber: number | null;
  readonly count: number;
}

/** The report an editor reads: where readers said they got stuck, by lesson. */
export async function stuckReport(): Promise<readonly StuckReportRow[]> {
  const rows = await db
    .select({
      lessonId: lessonRatings.lessonId,
      stuckStepId: lessonRatings.stuckStepId,
      slug: lessons.slug,
      title: lessons.title,
    })
    .from(lessonRatings)
    .innerJoin(lessons, eq(lessons.id, lessonRatings.lessonId))
    // A rating can be on a challenge as well as a lesson: both are rows here, so this reader takes both
    // kinds on purpose rather than by forgetting to choose.
    .where(withChallenges());

  const counts = stuckCounts(rows);
  const byLesson = new Map<string, { slug: string; title: string }>();
  for (const row of rows) byLesson.set(row.lessonId, { slug: row.slug, title: row.title });

  const report: StuckReportRow[] = [];
  for (const count of counts) {
    const lesson = byLesson.get(count.lessonId);
    if (!lesson) continue;
    report.push({
      lessonSlug: lesson.slug,
      lessonTitle: lesson.title,
      stepId: count.stepId,
      stepNumber: await stepNumberIn(lesson.slug, count.stepId),
      count: count.count,
    });
  }
  return report;
}

/** The step's position in the newest version of a lesson, by step id. */
async function stepNumberIn(slug: string, stepId: string): Promise<number | null> {
  const rows = await db
    .select({ content: lessonVersions.content })
    .from(lessons)
    .innerJoin(lessonVersions, eq(lessonVersions.lessonId, lessons.id))
    .where(and(eq(lessons.slug, slug), withChallenges()))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const content = rows[0]?.content as { do?: { steps?: { id?: string }[] } } | undefined;
  const index = content?.do?.steps?.findIndex((step) => step.id === stepId) ?? -1;
  return index >= 0 ? index + 1 : null;
}
