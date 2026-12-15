/**
 * Search over the catalogue: the same rule as every other read, asked once more.
 *
 * A result is a lesson this reader may open, so the search asks the page's own question instead of listing
 * rows and letting the click refuse them. A draft never appears; a paid lesson appears only for a reader
 * holding a live entitlement.
 *
 * The corpus is small enough to scan: one query for the published rows, one for their versions, and the
 * matching done in memory. That is a decision, not an oversight - a text index over a block tree buys
 * nothing at this size and costs a second copy of the prose to keep in step. When the catalogue outgrows
 * one page of rows, this is the file to give an index.
 */
import { and, desc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { fold, squeeze, textOf } from '@/content/blocks/text';
import type { Lesson } from '@/content/lesson/schema';
import { chapters, lessons, lessonVersions, tracks } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { hasEntitlement } from '@/modules/billing/access';
import { isPublished } from '@/modules/content/publication';
import { lessonsOnly } from './lesson-kind';

export const MAX_RESULTS = 20;
const SNIPPET_RADIUS = 60;

export interface SearchHit {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly trackTitle: string;
  readonly chapterTitle: string;
  /** The words around the first match, or the summary when the title is what matched. */
  readonly snippet: string;
}

/** The words a query is made of, folded and deduplicated, capped so one query cannot become a scan of
 *  every word in the corpus. */
export function queryWords(query: string): readonly string[] {
  return [...new Set(foldWords(query))].slice(0, 6);
}

function foldWords(query: string): string[] {
  return squeeze(query)
    .split(' ')
    .map((word) => fold(word))
    .filter((word) => word.length > 1);
}

/** Does this document hold every word of the query? */
export function matches(document: string, words: readonly string[]): boolean {
  const folded = fold(squeeze(document));
  return words.every((word) => folded.includes(word));
}

/** The first place the query lands, with a little either side, so a result shows why it is one. */
export function snippetFor(body: string, words: readonly string[], fallback: string): string {
  const flat = squeeze(body);
  const folded = fold(flat);
  const at = words
    .map((word) => folded.indexOf(word))
    .filter((index) => index >= 0)
    .sort((a, b) => a - b)[0];
  if (at === undefined) return fallback;
  const start = Math.max(0, at - SNIPPET_RADIUS);
  const end = Math.min(flat.length, at + SNIPPET_RADIUS);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

export async function searchCatalog(actor: Actor | null, query: string): Promise<readonly SearchHit[]> {
  const words = queryWords(query);
  if (words.length === 0 || !can(actor, 'catalog:read')) return [];

  const rows = await db
    .select({
      id: lessons.id,
      slug: lessons.slug,
      title: lessons.title,
      summary: lessons.summary,
      access: lessons.access,
      status: lessons.status,
      publishedAt: lessons.publishedAt,
      trackTitle: tracks.title,
      chapterTitle: chapters.title,
    })
    .from(lessons)
    .innerJoin(chapters, eq(chapters.id, lessons.chapterId))
    .innerJoin(tracks, eq(tracks.id, chapters.trackId))
    .where(
      and(
        eq(lessons.status, 'published'),
        isNotNull(lessons.publishedAt),
        lessonsOnly(),
        ne(tracks.slug, 'test-fixtures'),
      ),
    );

  const readable = rows.filter((row) => isPublished(row));
  if (readable.length === 0) return [];

  const versions = await db
    .select({ lessonId: lessonVersions.lessonId, content: lessonVersions.content })
    .from(lessonVersions)
    .where(
      inArray(
        lessonVersions.lessonId,
        readable.map((row) => row.id),
      ),
    )
    .orderBy(desc(lessonVersions.version));
  const latest = new Map<string, Lesson>();
  for (const version of versions) {
    if (!latest.has(version.lessonId)) latest.set(version.lessonId, version.content as Lesson);
  }

  const entitled =
    actor !== null && readable.some((row) => row.access === 'paid')
      ? await hasEntitlement(actor.email)
      : false;

  const hits: SearchHit[] = [];
  for (const row of readable) {
    const content = latest.get(row.id);
    if (!content) continue;
    if (!can(actor, 'lesson:read', { kind: 'lesson', access: row.access, published: true, entitled }))
      continue;

    const body = squeeze(textOf(content));
    if (!matches(`${row.title} ${row.summary} ${body}`, words)) continue;

    hits.push({
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      trackTitle: row.trackTitle,
      chapterTitle: row.chapterTitle,
      snippet: snippetFor(body, words, row.summary),
    });
    if (hits.length === MAX_RESULTS) break;
  }
  return hits;
}
