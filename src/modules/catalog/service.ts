/**
 * The catalogue service.
 *
 * Every read here asks `can()` first, so a page cannot show something the policy
 * would refuse: the page calls the service, and the service refuses.
 */
import { and, desc, eq, inArray, isNotNull, ne, sql } from 'drizzle-orm';
import type { Lesson } from '@/content/lesson/schema';
import { chapters, lessonSkills, lessons, lessonVersions, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { hasEntitlement } from '@/modules/billing/access';
import { isPublished } from '@/modules/content/publication';
import { progressByLesson } from '@/modules/lessons/progress';
import { lessonsOnly } from './lesson-kind';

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
        lessonsOnly(),
      ),
    )
    .where(eq(tracks.status, 'published'))
    .groupBy(tracks.id, tracks.slug, tracks.title, tracks.summary, tracks.position)
    .orderBy(tracks.position);
  return rows;
}

export interface LessonView {
  /** The lesson row id: progress and proofs are keyed on it, not on the slug. */
  readonly id: string;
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
      status: lessons.status,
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

  // A page is public only when the status and the date both say so. Reading the date
  // alone showed an archived lesson to anonymous visitors while every count had
  // stopped counting it; that disagreement is what this predicate exists to end.
  const published = isPublished(row);
  // The policy decides; this hands it the one fact it cannot know - whether the reader holds a live
  // entitlement. Only asked for a paid lesson, so a free page costs no query.
  const entitled = row.access === 'paid' && actor !== null ? await hasEntitlement(actor.email) : false;
  if (!can(actor, 'lesson:read', { kind: 'lesson', access: row.access, published, entitled })) return null;

  const version = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, row.id))
    .orderBy(desc(lessonVersions.version))
    .limit(1);

  const content = version[0]?.content as Lesson | undefined;
  if (!content) return null;

  return {
    id: row.id,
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

export interface CatalogLesson {
  /** The row id: progress is keyed on it, so the catalogue can say "finished". */
  readonly id: string;
  readonly slug: string;
  readonly title: string;
  readonly position: number;
  readonly published: boolean;
  readonly sample: boolean;
  /** This reader's own state, and null for a lesson they have not started. */
  readonly state: 'in_progress' | 'completed' | null;
}

export interface CatalogChapter {
  readonly slug: string;
  readonly title: string;
  readonly position: number;
  readonly lessons: readonly CatalogLesson[];
}

export interface CatalogTrack {
  readonly slug: string;
  readonly title: string;
  readonly chapters: readonly CatalogChapter[];
}

/**
 * The catalogue as a reader may see it: every lesson the policy allows, grouped the
 * way it is stored. An anonymous visitor gets published lessons only; an editor also
 * gets the drafts, marked, because a draft nobody can find is a draft nobody checks.
 */
export async function listCatalog(actor: Actor | null): Promise<readonly CatalogTrack[]> {
  if (!can(actor, 'catalog:read')) return [];

  const rows = await db
    .select({
      trackSlug: tracks.slug,
      trackTitle: tracks.title,
      chapterSlug: chapters.slug,
      chapterTitle: chapters.title,
      chapterPosition: chapters.position,
      lessonId: lessons.id,
      lessonSlug: lessons.slug,
      lessonTitle: lessons.title,
      lessonPosition: lessons.position,
      lessonAccess: lessons.access,
      lessonSample: lessons.sample,
      lessonStatus: lessons.status,
      lessonPublishedAt: lessons.publishedAt,
    })
    .from(tracks)
    .innerJoin(chapters, eq(chapters.trackId, tracks.id))
    .leftJoin(lessons, and(eq(lessons.chapterId, chapters.id), lessonsOnly()))
    // The gate's own lesson lives in this track. It is a real lesson with a real version, so
    // the publishing specs publish something rather than a real lesson, but it is not part of
    // anyone's catalogue: a fixture that shows up in a reader's count makes every count in
    // every other spec wrong. Named here rather than hidden by convention.
    .where(ne(tracks.slug, 'test-fixtures'))
    .orderBy(tracks.position, chapters.position, lessons.position);

  const states = await progressByLesson(actor);

  const byTrack = new Map<
    string,
    {
      title: string;
      chapters: Map<string, { slug: string; title: string; position: number; lessons: CatalogLesson[] }>;
    }
  >();

  for (const row of rows) {
    let track = byTrack.get(row.trackSlug);
    if (!track) {
      track = { title: row.trackTitle, chapters: new Map() };
      byTrack.set(row.trackSlug, track);
    }
    let chapter = track.chapters.get(row.chapterSlug);
    if (!chapter) {
      chapter = {
        slug: row.chapterSlug,
        title: row.chapterTitle,
        position: row.chapterPosition,
        lessons: [],
      };
      track.chapters.set(row.chapterSlug, chapter);
    }
    if (!row.lessonId || !row.lessonSlug || !row.lessonTitle) continue;

    // The chapter may have no lesson in this row at all (left join): a null status is
    // "no lesson here", not a publication state.
    const published =
      row.lessonStatus !== null &&
      isPublished({ status: row.lessonStatus, publishedAt: row.lessonPublishedAt });
    const access = row.lessonAccess === 'paid' ? 'paid' : 'free';
    const entitled = access === 'paid' && actor !== null ? await hasEntitlement(actor.email) : false;
    if (!can(actor, 'lesson:read', { kind: 'lesson', access, published, entitled })) continue;
    chapter.lessons.push({
      id: row.lessonId,
      slug: row.lessonSlug,
      title: row.lessonTitle,
      position: row.lessonPosition ?? 0,
      published,
      sample: row.lessonSample === true,
      state: states.get(row.lessonId) ?? null,
    });
  }

  return [...byTrack.entries()]
    .map(([slug, track]) => ({
      slug,
      title: track.title,
      chapters: [...track.chapters.values()].filter((chapter) => chapter.lessons.length > 0),
    }))
    .filter((track) => track.chapters.length > 0);
}

export interface NextLesson {
  readonly slug: string;
  readonly title: string;
}

/**
 * The lesson that follows this one for this reader.
 *
 * The order is the path's, not the table's: the rest of this chapter, then the chapter's task, then the next
 * chapter of the same track, then the next track. It used to be one flat list of everything the reader may
 * read, which made any lesson added anywhere the "next" of whatever happened to sort before it - a lesson in
 * another track could take the place of the chapter's own task. A path that a lesson from elsewhere can cut
 * into is not a path.
 *
 * Taken from the same list the catalogue renders, so a lesson the policy would not show them is not offered
 * as "next". The last lesson of the last track has none, and the page says nothing rather than linking
 * somewhere that does not exist.
 */
export async function nextLessonAfter(actor: Actor | null, slug: string): Promise<NextLesson | null> {
  const catalog = await listCatalog(actor);
  for (const [trackIndex, track] of catalog.entries()) {
    for (const [chapterIndex, chapter] of track.chapters.entries()) {
      const at = chapter.lessons.findIndex((lesson) => lesson.slug === slug);
      if (at === -1) continue;

      // The rest of this chapter first.
      const later = chapter.lessons[at + 1];
      if (later) return { slug: later.slug, title: later.title };

      // Then the chapter's own task, which is the end of the chapter and is reached from the lesson before it
      // rather than by guessing the slug.
      const challenge = await chapterChallenge(actor, slug);
      if (challenge) return challenge;

      // Then the next chapter of this track, then the first chapter of the next track.
      const after = catalog
        .slice(trackIndex)
        .flatMap((nextTrack, offset) =>
          offset === 0 ? nextTrack.chapters.slice(chapterIndex + 1) : nextTrack.chapters,
        )
        .find((candidate) => candidate.lessons.length > 0);
      const first = after?.lessons[0];
      return first ? { slug: first.slug, title: first.title } : null;
    }
  }
  return null;
}

/** The chapter's task, when this reader may open it. */
async function chapterChallenge(actor: Actor | null, slug: string): Promise<NextLesson | null> {
  const mine = await db
    .select({ chapterId: lessons.chapterId })
    .from(lessons)
    .where(eq(lessons.slug, slug))
    .limit(1);
  const chapterId = mine[0]?.chapterId;
  if (!chapterId) return null;

  const rows = await db
    .select({
      slug: lessons.slug,
      title: lessons.title,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      access: lessons.access,
    })
    .from(lessons)
    .where(and(eq(lessons.kind, 'challenge'), eq(lessons.chapterId, chapterId)))
    .limit(1);
  const challenge = rows[0];
  if (!challenge) return null;
  const readable = can(actor, 'lesson:read', {
    kind: 'lesson',
    access: challenge.access === 'paid' ? 'paid' : 'free',
    published: isPublished(challenge),
  });
  return readable ? { slug: challenge.slug, title: challenge.title } : null;
}

/**
 * Lessons that teach the same skills as this one, so a refused criterion can point
 * somewhere instead of leaving the learner to guess.
 *
 * Same policy as the catalogue: a lesson the reader may not open is not offered. When
 * there is nothing to offer the page says so in words - "no other lesson covers this yet"
 * is a useful answer, and an empty list under a heading is not.
 */
export async function lessonsSharingSkills(
  actor: Actor | null,
  lessonId: string,
  limit = 3,
): Promise<readonly NextLesson[]> {
  const mine = await db
    .select({ skillId: lessonSkills.skillId })
    .from(lessonSkills)
    .where(eq(lessonSkills.lessonId, lessonId));
  if (mine.length === 0) return [];

  const rows = await db
    .select({
      slug: lessons.slug,
      title: lessons.title,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      access: lessons.access,
    })
    .from(lessonSkills)
    .innerJoin(lessons, eq(lessons.id, lessonSkills.lessonId))
    .where(
      and(
        lessonsOnly(),
        inArray(
          lessonSkills.skillId,
          mine.map((row) => row.skillId),
        ),
        ne(lessonSkills.lessonId, lessonId),
      ),
    )
    .orderBy(lessons.position)
    .limit(limit * 3);

  return rows
    .filter((row) =>
      can(actor, 'lesson:read', {
        kind: 'lesson',
        access: row.access === 'paid' ? 'paid' : 'free',
        published: isPublished(row),
      }),
    )
    .slice(0, limit)
    .map((row) => ({ slug: row.slug, title: row.title }));
}
