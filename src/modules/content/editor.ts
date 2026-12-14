/**
 * What a person who writes content needs to see: every lesson, published or not, with
 * the one fact that decides what a visitor sees.
 *
 * The list is not the catalogue. The catalogue answers "what may this reader open"; this
 * answers "what exists and in what state", and only people who may create a lesson may
 * ask it.
 */
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { chapters, lessons, lessonVersions, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { withChallenges } from '@/modules/catalog/lesson-kind';
import { isPublished } from './publication';

export interface EditableLesson {
  readonly id: string;
  readonly slug: string;
  /** The published title: the one a visitor read. */
  readonly title: string;
  /** The title in the newest version, which may not be published yet. */
  readonly versionTitle: string | null;
  readonly kind: 'lesson' | 'challenge';
  readonly status: 'draft' | 'in_review' | 'published' | 'archived';
  readonly published: boolean;
  readonly chapterTitle: string;
  readonly trackTitle: string;
  readonly versions: number;
  readonly updatedAt: Date;
}

/** Every lesson, for someone who may write one. Empty for everyone else, and the page
 *  refuses before it asks. */
export async function listEditableLessons(actor: Actor | null): Promise<readonly EditableLesson[]> {
  if (!can(actor, 'lesson:create')) return [];

  const rows = await db
    .select({
      id: lessons.id,
      slug: lessons.slug,
      title: lessons.title,
      /** The newest version's title, when it has one: what the editor last wrote. */
      versionTitle: sql<string | null>`(
        select (${lessonVersions.content} ->> 'title')
        from ${lessonVersions}
        where ${lessonVersions.lessonId} = ${lessons.id}
        order by ${lessonVersions.version} desc
        limit 1
      )`,
      kind: lessons.kind,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      versions:
        sql<number>`(select count(*) from ${lessonVersions} where ${lessonVersions.lessonId} = ${lessons.id})`.mapWith(
          Number,
        ),
      chapterTitle: chapters.title,
      trackTitle: tracks.title,
      updatedAt: lessons.updatedAt,
    })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(tracks, eq(tracks.id, chapters.trackId))
    .where(withChallenges())
    .orderBy(asc(tracks.position), asc(chapters.position), asc(lessons.position));

  return rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    versionTitle: row.versionTitle,
    kind: row.kind,
    status: row.status,
    published: isPublished(row),
    chapterTitle: row.chapterTitle,
    trackTitle: row.trackTitle,
    versions: row.versions,
    updatedAt: row.updatedAt,
  }));
}

/** The newest version's change note, so the list can say what changed last without
 *  opening the lesson. */
export async function lastChangeNotes(actor: Actor | null): Promise<Map<string, string>> {
  if (!can(actor, 'lesson:create')) return new Map();
  const rows = await db
    .select({ lessonId: lessonVersions.lessonId, note: lessonVersions.changeNote })
    .from(lessonVersions)
    .orderBy(desc(lessonVersions.version));
  const out = new Map<string, string>();
  for (const row of rows) {
    if (row.note && !out.has(row.lessonId)) out.set(row.lessonId, row.note);
  }
  return out;
}

export interface EditableLessonDetail {
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly status: 'draft' | 'in_review' | 'published' | 'archived';
  readonly published: boolean;
  readonly versions: number;
  /** The markdown of the newest version, or null for a lesson that came from nowhere. */
  readonly source: string | null;
}

/** One lesson, for the person about to edit it. */
export async function getEditableLesson(
  actor: Actor | null,
  slug: string,
): Promise<EditableLessonDetail | null> {
  if (!can(actor, 'lesson:create')) return null;

  const rows = await db
    .select({
      id: lessons.id,
      slug: lessons.slug,
      title: lessons.title,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      versions:
        sql<number>`(select count(*) from ${lessonVersions} where ${lessonVersions.lessonId} = ${lessons.id})`.mapWith(
          Number,
        ),
    })
    .from(lessons)
    .where(and(eq(lessons.slug, slug), withChallenges()))
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  // Counted in its own query rather than as a correlated subquery in the select: the
  // subquery answered zero for a lesson that had a version, and a zero here hides the
  // publish switch on the lesson's own page.
  const versionRows = await db
    .select({ source: lessonVersions.source })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, row.id))
    .orderBy(desc(lessonVersions.version));

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    published: isPublished(row),
    versions: versionRows.length,
    source: versionRows[0]?.source ?? null,
  };
}
