/**
 * The catalogue service.
 *
 * Every read here asks `can()` first, so a page cannot show something the policy
 * would refuse: the page calls the service, and the service refuses.
 */
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { Lesson } from '@/content/lesson/schema';
import { chapters, lessons, lessonVersions, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

export interface TrackSummary {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly lessonCount: number;
}

export async function listPublishedTracks(actor: Actor | null): Promise<readonly TrackSummary[]> {
  if (!can(actor, 'catalog:read')) return [];
  const rows = await db
    .select({
      slug: tracks.slug,
      title: tracks.title,
      summary: tracks.summary,
      lessonCount: sql<number>`count(${lessons.id})`.mapWith(Number),
    })
    .from(tracks)
    .leftJoin(chapters, eq(chapters.trackId, tracks.id))
    .leftJoin(
      lessons,
      and(
        eq(lessons.chapterId, chapters.id),
        isNotNull(lessons.publishedAt),
        eq(lessons.status, 'published'),
      ),
    )
    .where(eq(tracks.status, 'published'))
    .groupBy(tracks.id, tracks.slug, tracks.title, tracks.summary, tracks.position)
    .orderBy(tracks.position);
  return rows;
}

export interface LessonView {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  /** A placeholder lesson, recorded at import rather than read from prose. */
  readonly sample: boolean;
  readonly access: 'free' | 'paid';
  readonly published: boolean;
  readonly trackTitle: string;
  readonly chapterTitle: string;
  readonly content: Lesson;
}

export async function getLessonForReading(actor: Actor | null, slug: string): Promise<LessonView | null> {
  if (!can(actor, 'catalog:read')) return null;

  const rows = await db
    .select({
      id: lessons.id,
      slug: lessons.slug,
      title: lessons.title,
      summary: lessons.summary,
      sample: lessons.sample,
      access: lessons.access,
      publishedAt: lessons.publishedAt,
      trackTitle: tracks.title,
      chapterTitle: chapters.title,
    })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(tracks, eq(tracks.id, chapters.trackId))
    .where(eq(lessons.slug, slug))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const published = row.publishedAt !== null;
  if (!can(actor, 'lesson:read', { kind: 'lesson', access: row.access, published })) return null;

  const version = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, row.id))
    .orderBy(desc(lessonVersions.version))
    .limit(1);

  const content = version[0]?.content as Lesson | undefined;
  if (!content) return null;

  return {
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    sample: row.sample,
    access: row.access,
    published,
    trackTitle: row.trackTitle,
    chapterTitle: row.chapterTitle,
    content,
  };
}
