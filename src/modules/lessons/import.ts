/**
 * Writing a lesson into the catalog.
 *
 * Ref 05's import path ends at "create a draft, never publish directly", so this
 * never touches `publishedAt` or `currentVersionId`: a lesson imported here is a
 * draft until someone publishes it. The decisions that need care (which version to
 * write, which step ids survive) are in import-plan.ts, which has no database and
 * is tested without one.
 */

import { and, eq } from 'drizzle-orm';
import type { Lesson, LmdFrontmatter } from '@/content/lesson/schema';
import { chapters, lessonSkills, lessons, lessonVersions, skills, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import { challengeOrderProblem } from './challenge-order';
import { type ExistingVersion, type ImportPlan, planImport } from './import-plan';

export interface ImportOutcome {
  readonly slug: string;
  readonly lessonId: string;
  readonly version: number;
  readonly wrote: boolean;
  readonly isNewLesson: boolean;
  readonly plan: ImportPlan;
}

async function ensureTrack(slug: string, title: string): Promise<string> {
  const found = await db
    .select({ id: tracks.id, title: tracks.title })
    .from(tracks)
    .where(eq(tracks.slug, slug))
    .limit(1);
  if (found[0]) {
    if (found[0].title !== title) {
      await db.update(tracks).set({ title, updatedAt: new Date() }).where(eq(tracks.id, found[0].id));
    }
    return found[0].id;
  }
  const inserted = await db
    .insert(tracks)
    .values({ slug, title, status: 'draft' })
    .returning({ id: tracks.id });
  const id = inserted[0]?.id;
  if (!id) throw new Error(`could not create track ${slug}`);
  return id;
}

async function ensureChapter(trackId: string, slug: string, title: string): Promise<string> {
  const found = await db
    .select({ id: chapters.id, title: chapters.title })
    .from(chapters)
    .where(and(eq(chapters.trackId, trackId), eq(chapters.slug, slug)))
    .limit(1);
  if (found[0]) {
    if (found[0].title !== title) {
      await db.update(chapters).set({ title, updatedAt: new Date() }).where(eq(chapters.id, found[0].id));
    }
    return found[0].id;
  }
  const inserted = await db
    .insert(chapters)
    .values({ trackId, slug, title, status: 'draft' })
    .returning({ id: chapters.id });
  const id = inserted[0]?.id;
  if (!id) throw new Error(`could not create chapter ${slug}`);
  return id;
}

async function ensureSkills(slugs: readonly string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const slug of slugs) {
    const found = await db.select({ id: skills.id }).from(skills).where(eq(skills.slug, slug)).limit(1);
    if (found[0]) {
      ids.push(found[0].id);
      continue;
    }
    const inserted = await db.insert(skills).values({ slug, title: slug }).returning({ id: skills.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error(`could not create skill ${slug}`);
    ids.push(id);
  }
  return ids;
}

/** The chapter's items, for the order rule: the challenge must be the last of them. */
async function chapterItems(
  chapterId: string,
): Promise<{ slug: string; kind: 'lesson' | 'challenge'; position: number }[]> {
  const rows = await db
    .select({ slug: lessons.slug, kind: lessons.kind, position: lessons.position })
    .from(lessons)
    .where(eq(lessons.chapterId, chapterId));
  return rows.map((row) => ({ slug: row.slug, kind: row.kind, position: row.position }));
}

export async function importLesson(
  frontmatter: LmdFrontmatter,
  lesson: Lesson,
  options: {
    readonly changeNote?: string;
    /** The LMD text this lesson was built from, kept so the editor can reopen it. */
    readonly source?: string;
    /** Who wrote this version: the CLI importer, or the person using the editor. */
    readonly createdBy?: string;
  } = {},
): Promise<ImportOutcome> {
  const trackId = await ensureTrack(frontmatter.track, frontmatter.track_title ?? frontmatter.track);
  const chapterId = await ensureChapter(
    trackId,
    frontmatter.chapter,
    frontmatter.chapter_title ?? frontmatter.chapter,
  );
  const skillIds = await ensureSkills(frontmatter.skills);

  // The frontmatter id is the lesson slug. It is looked up across the catalog, not
  // just inside this chapter, so a lesson that moved chapter is updated in place
  // rather than duplicated.
  const matches = await db
    .select({
      id: lessons.id,
      chapterId: lessons.chapterId,
      publishedAt: lessons.publishedAt,
      currentVersionId: lessons.currentVersionId,
    })
    .from(lessons)
    .where(eq(lessons.slug, frontmatter.id));
  if (matches.length > 1) {
    throw new Error(
      frontmatter.id +
        ' exists ' +
        matches.length +
        ' times; the import id has to be unique to update in place',
    );
  }

  const row = matches[0];
  let lessonId: string;
  if (row) {
    lessonId = row.id;
    await db
      .update(lessons)
      .set({
        chapterId,
        // No title here: `lessons.title` is the title a list shows without opening a
        // version, and it is written by the publish path from the version being published.
        // A draft's new title lives in its version, where a reader of the history finds it.
        summary: frontmatter.summary,
        position: frontmatter.order,
        estMinutes: frontmatter.minutes,
        access: frontmatter.access,
        sample: frontmatter.sample ?? false,
        updatedAt: new Date(),
      })
      .where(eq(lessons.id, lessonId));
  } else {
    const inserted = await db
      .insert(lessons)
      .values({
        chapterId,
        slug: frontmatter.id,
        title: frontmatter.title,
        kind: lesson.kind,
        summary: frontmatter.summary,
        position: frontmatter.order,
        estMinutes: frontmatter.minutes,
        access: frontmatter.access,
        sample: frontmatter.sample ?? false,
        status: 'draft',
      })
      .returning({ id: lessons.id });
    const id = inserted[0]?.id;
    if (!id) throw new Error(`could not create lesson ${frontmatter.id}`);
    lessonId = id;
  }

  const versionRows = await db
    .select({
      id: lessonVersions.id,
      version: lessonVersions.version,
      content: lessonVersions.content,
    })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, lessonId));

  const published = row?.publishedAt !== null && row?.publishedAt !== undefined;
  const existing: ExistingVersion[] = versionRows.map((entry) => ({
    version: entry.version,
    content: entry.content as Lesson,
    current: published && entry.id === row?.currentVersionId,
  }));

  const plan = planImport(lesson, existing.length > 0 ? { versions: existing } : null);

  if (plan.writeVersion) {
    const sameNumber = versionRows.find((entry) => entry.version === plan.version);
    if (sameNumber) {
      await db
        .update(lessonVersions)
        .set({
          content: plan.content,
          changeNote: options.changeNote ?? null,
          source: options.source ?? null,
        })
        .where(eq(lessonVersions.id, sameNumber.id));
    } else {
      await db.insert(lessonVersions).values({
        lessonId,
        version: plan.version,
        content: plan.content,
        changeNote: options.changeNote ?? null,
        source: options.source ?? null,
        createdBy: options.createdBy ?? 'importer',
      });
    }
  }

  await db.delete(lessonSkills).where(eq(lessonSkills.lessonId, lessonId));
  if (skillIds.length > 0) {
    await db.insert(lessonSkills).values(skillIds.map((skillId) => ({ lessonId, skillId })));
  }

  // The chapter is asked once the row exists, so the check sees the file that was just
  // written: a challenge that is not last, or a lesson that landed after one, fails here
  // instead of producing a «ارجع إلى» card pointing at work nobody was told to do first.
  const problem = challengeOrderProblem(await chapterItems(chapterId));
  if (problem) throw new Error(problem);

  return {
    slug: frontmatter.id,
    lessonId,
    version: plan.version,
    wrote: plan.writeVersion,
    isNewLesson: plan.isNewLesson,
    plan,
  };
}
