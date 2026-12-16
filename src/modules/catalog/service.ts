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
  /** How long the lesson says it takes: the poster prints it, and a card could. */
  readonly estMinutes: number;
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
      estMinutes: lessons.estMinutes,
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
    estMinutes: row.estMinutes,
    trackTitle: row.trackTitle,
    chapterTitle: row.chapterTitle,
    content,
  };
}

/** Every published lesson, with the date it was published: what a sitemap lists and a crawler may index. A
 *  draft is not in it, and neither is the gate's own fixture track. */
export async function publishedLessonsForSitemap(): Promise<
  readonly { readonly slug: string; readonly publishedAt: Date }[]
> {
  const rows = await db
    .select({ slug: lessons.slug, publishedAt: lessons.publishedAt })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(tracks, eq(tracks.id, chapters.trackId))
    .where(
      and(
        eq(lessons.status, 'published'),
        isNotNull(lessons.publishedAt),
        // A paid lesson answers 404 to a visitor who is not entitled, so it does not belong in a sitemap: a sitemap
        // entry is a promise of a page, and this one would be a promise of a refusal. It is also `noindex` on its
        // own page for the same reason.
        eq(lessons.access, 'free'),
        lessonsOnly(),
        ne(tracks.slug, 'test-fixtures'),
      ),
    )
    .orderBy(tracks.position, chapters.position, lessons.position);
  return rows.map((row) => ({ slug: row.slug, publishedAt: row.publishedAt as Date }));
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

/** The path a reader walks, as `nextOnPath` needs it: the lessons of each chapter, and the chapter's task when
 *  this reader may open it. */
export interface PathChapter {
  readonly lessons: readonly NextLesson[];
  readonly challenge: NextLesson | null;
}

export interface PathTrack {
  readonly chapters: readonly PathChapter[];
}

/**
 * The next thing on the path, as a rule over the path itself.
 *
 * Four steps, in this order: the rest of this chapter, then the chapter's task, then the next chapter of this
 * track, then the next track. It is a pure function over the catalogue because the order is a rule worth
 * testing on its own: it used to be one flat list of everything the reader may read, so any lesson added
 * anywhere became the "next" of whatever sorted before it, and a lesson from another track took the place of
 * the chapter's own task. A fixture that enters the catalogue changes the catalogue's order, and the only
 * thing that caught it was a spec that happened to look at that link.
 *
 * The caller decides which challenges are on the path (policy needs an actor); this decides the order.
 */
export function nextOnPath(path: readonly PathTrack[], slug: string): NextLesson | null {
  for (const [trackIndex, track] of path.entries()) {
    for (const [chapterIndex, chapter] of track.chapters.entries()) {
      const at = chapter.lessons.findIndex((lesson) => lesson.slug === slug);
      if (at === -1 && chapter.challenge?.slug !== slug) continue;

      // Inside the chapter: the next lesson, then the chapter's task. A task is the end of its chapter, so
      // landing on the task itself means the rest of the path is past it.
      if (at >= 0) {
        const later = chapter.lessons[at + 1];
        if (later) return later;
        if (chapter.challenge) return chapter.challenge;
      }

      const nextChapter = track.chapters
        .slice(chapterIndex + 1)
        .find((candidate) => candidate.lessons.length > 0);
      if (nextChapter) return nextChapter.lessons[0] ?? null;

      for (const following of path.slice(trackIndex + 1)) {
        const first = following.chapters.find((candidate) => candidate.lessons.length > 0)?.lessons[0];
        if (first) return first;
      }
      return null;
    }
  }
  return null;
}

/**
 * The lesson that follows this one for this reader.
 *
 * Built from the same list the catalogue renders, so a lesson the policy would not show them is not offered as
 * "next", and a chapter's task is only on the path when they may open it. The order itself is `nextOnPath`.
 */
export async function nextLessonAfter(actor: Actor | null, slug: string): Promise<NextLesson | null> {
  const catalog = await listCatalog(actor);
  const chapterIds = await db
    .select({ id: chapters.id, slug: chapters.slug, trackId: chapters.trackId })
    .from(chapters);
  const challengeRows = await db
    .select({
      chapterId: lessons.chapterId,
      slug: lessons.slug,
      title: lessons.title,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      access: lessons.access,
    })
    .from(lessons)
    .where(eq(lessons.kind, 'challenge'));
  const challenges = new Map<string, NextLesson>();
  for (const row of challengeRows) {
    const readable = can(actor, 'lesson:read', {
      kind: 'lesson',
      access: row.access === 'paid' ? 'paid' : 'free',
      published: isPublished(row),
    });
    if (readable) challenges.set(row.chapterId, { slug: row.slug, title: row.title });
  }
  const chapterIdBySlug = new Map(chapterIds.map((row) => [row.slug, row.id]));

  const path: PathTrack[] = catalog.map((track) => ({
    chapters: track.chapters.map((chapter) => ({
      lessons: chapter.lessons.map((lesson) => ({ slug: lesson.slug, title: lesson.title })),
      challenge: challenges.get(chapterIdBySlug.get(chapter.slug) ?? '') ?? null,
    })),
  }));
  return nextOnPath(path, slug);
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
