/**
 * What "published" means, in one place.
 *
 * Publication used to be decided twice: the catalogue count asked for
 * `status = 'published'` and a `publishedAt`, while the lesson page looked at
 * `publishedAt` alone. The two disagreed, and the disagreement was measured: a lesson
 * marked `archived` that still carried a `publishedAt` was shown to an anonymous
 * visitor while every count in the app had stopped counting it. An archived lesson was
 * live in public and absent from every number that describes the catalogue.
 *
 * So: one predicate (`isPublished`) that every reader uses, and one writer
 * (`publishLesson`) that is the only code allowed to set the three columns that make a
 * lesson public. `publicationWritesOutside` scans the source for a second writer, and
 * the test feeds it an invented violation to prove it catches one.
 */
import { and, desc, eq } from 'drizzle-orm';
import { lessons, lessonVersions } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { recordAudit } from '@/modules/admin/audit';
import { withChallenges } from '@/modules/catalog/lesson-kind';

export interface PublicationState {
  readonly status: 'draft' | 'in_review' | 'published' | 'archived';
  readonly publishedAt: Date | null;
}

/**
 * A lesson is public only when both say so. Either one alone is a half-published
 * lesson, and a half-published lesson is what the badge and the page disagreed about.
 */
export function isPublished(row: PublicationState): boolean {
  return row.status === 'published' && row.publishedAt !== null;
}

export type PublishRefusal = 'not-allowed' | 'no-version' | 'already-published' | 'missing';

export type PublishResult =
  | { readonly ok: true; readonly versionId: string; readonly version: number }
  | { readonly ok: false; readonly reason: PublishRefusal };

/**
 * Make a lesson public, and say which version became the one a learner reads.
 *
 * The three columns move together in one statement: `status`, `publishedAt` and
 * `currentVersionId`. A lesson with no version is refused rather than published empty,
 * because a public page that renders nothing is worse than a 404: it looks like content
 * that failed rather than content that does not exist yet.
 */
export async function publishLesson(actor: Actor | null, lessonId: string): Promise<PublishResult> {
  if (!can(actor, 'lesson:publish')) return { ok: false, reason: 'not-allowed' };

  const rows = await db
    .select({ id: lessons.id, status: lessons.status, publishedAt: lessons.publishedAt })
    .from(lessons)
    // A challenge is published by the same writer as a lesson, so this reader takes
    // both kinds on purpose rather than by forgetting to choose.
    .where(and(eq(lessons.id, lessonId), withChallenges()))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'missing' };
  if (isPublished(row)) return { ok: false, reason: 'already-published' };

  const latest = await db
    .select({ id: lessonVersions.id, version: lessonVersions.version, content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const version = latest[0];
  if (!version) return { ok: false, reason: 'no-version' };

  // The row's title is derived from the version being published, in the same statement
  // that makes the version public: a list shows the title a visitor actually read.
  const publishedTitle = (version.content as { title?: string }).title;

  await db
    .update(lessons)
    .set({
      status: 'published',
      publishedAt: new Date(),
      currentVersionId: version.id,
      ...(publishedTitle ? { title: publishedTitle } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(lessons.id, lessonId), eq(lessons.status, row.status)));

  await recordAudit(actor, {
    action: 'lesson.publish',
    entityId: lessonId,
    summary: 'نُشر درس (النسخة ' + version.version + ')',
    detail: { version: version.version },
  });

  return { ok: true, versionId: version.id, version: version.version };
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const WRITER = 'src/modules/content/publication.ts';
const PUBLICATION_FIELD = /^\s*(status|publishedAt|published_at|title)\s*:/m;
const WRITE_BLOCK = /\.(set|values)\(\s*\{([\s\S]*?)\}\s*\)/g;

/**
 * Files that write a publication column on `lessons` outside the one writer.
 *
 * The importer is the one allowed second writer, and only for a row it is creating: a new
 * row needs a status and a label to exist in a list, and it can only ever be born a draft.
 * Every later write of `status`, `publishedAt` or `title` comes from the publish path, so
 * the title a visitor reads is the title of the version that was published. The file is
 * listed by name rather than pattern-matched, so a new one has to be added on purpose.
 */
const ALLOWED = new Set([WRITER, 'src/modules/lessons/import.ts']);

export function publicationWritesOutsideTheWriter(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (ALLOWED.has(file.path)) continue;
    for (const match of file.text.matchAll(WRITE_BLOCK)) {
      const block = match[2] ?? '';
      if (PUBLICATION_FIELD.test(block)) offenders.push(`${file.path}: ${match[0].slice(0, 60)}`);
    }
  }
  return offenders;
}

/**
 * Take a lesson out of public view again.
 *
 * The pair of `publishLesson`, and it exists for the same reason the guard exists: a
 * state that can only go one way cannot be tested and cannot be corrected. Unpublishing
 * clears the date and the status together, so no row is ever left half-public, which is
 * exactly the shape that made an archived lesson visible.
 */
export async function unpublishLesson(actor: Actor | null, lessonId: string): Promise<PublishResult> {
  if (!can(actor, 'lesson:publish')) return { ok: false, reason: 'not-allowed' };

  const rows = await db
    .select({ id: lessons.id, status: lessons.status, publishedAt: lessons.publishedAt })
    .from(lessons)
    .where(and(eq(lessons.id, lessonId), withChallenges()))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'missing' };
  if (!isPublished(row)) return { ok: false, reason: 'already-published' };

  // The row's label goes back to the newest version's title with the publication it came
  // from. Leaving it alone left a lesson labelled with the title of a version that is no
  // longer public, and every list and every "next" link then showed a title nobody reads.
  const latest = await db
    .select({ content: lessonVersions.content })
    .from(lessonVersions)
    .where(eq(lessonVersions.lessonId, lessonId))
    .orderBy(desc(lessonVersions.version))
    .limit(1);
  const label = (latest[0]?.content as { title?: string } | undefined)?.title;

  await db
    .update(lessons)
    .set({
      status: 'draft',
      publishedAt: null,
      currentVersionId: null,
      ...(label ? { title: label } : {}),
      updatedAt: new Date(),
    })
    .where(eq(lessons.id, lessonId));

  await recordAudit(actor, {
    action: 'lesson.unpublish',
    entityId: lessonId,
    summary: 'أُوقف نشر درس',
  });

  return { ok: true, versionId: '', version: 0 };
}
