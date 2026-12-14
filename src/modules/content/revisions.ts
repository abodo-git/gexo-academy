/**
 * The last ten saves of a draft, and the only code allowed to touch them.
 *
 * A draft is rewritten in place: the same `lesson_versions` row is updated on every save, so
 * the published history says nothing about what the draft said five saves ago. This module
 * keeps that history where the writer can reach it and nobody else can.
 *
 * Two rules, both enforced rather than intended:
 * - One writer. `recordRevision` is the only code that inserts, and it trims to the newest ten
 *   in the same call, so "last ten" is a property of the table, not a promise in a comment.
 * - No learner, no count, no search. `listRevisions` and `getRevision` are called by the editor
 *   page and its actions; `revisionReadsOutsideTheEditor` scans the source and fails on any
 *   other file that names the table, and the test feeds it an invented violation to prove it
 *   catches one.
 */
import { and, desc, eq, notInArray } from 'drizzle-orm';
import { lessonDraftRevisions } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

/** How many saves a draft keeps. Ten, so the tenth save is still reachable and the eleventh
 *  is the one that goes, oldest first. */
export const KEPT_REVISIONS = 10;

export interface DraftRevisionSummary {
  readonly id: string;
  readonly savedBy: string;
  readonly savedAt: Date;
  /** The first line of the source, so a list of ten is readable without opening each one. */
  readonly firstLine: string;
  readonly bytes: number;
}

export interface DraftRevision extends DraftRevisionSummary {
  readonly source: string;
}

function firstLineOf(source: string): string {
  // The title line is the one that tells a list of ten saves apart, and it lives in the
  // frontmatter; the first line of the file is `---` and the second is a key like `id:`.
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.startsWith('title:')) return trimmed.replace(/^title:\s*/, '').slice(0, 80);
  }
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed === '---' || /^[a-z_]+:/.test(trimmed)) continue;
    return trimmed.slice(0, 80);
  }
  return '';
}

/**
 * Keep one save, and keep only the newest ten for that lesson.
 *
 * Called after a save that actually wrote something: a save that changed nothing must not
 * produce a revision, or the ten slots fill with identical copies of the same text.
 */
export async function recordRevision(lessonId: string, source: string, savedBy: string): Promise<void> {
  await db.insert(lessonDraftRevisions).values({ lessonId, source, savedBy });
  const newest = await db
    .select({ id: lessonDraftRevisions.id })
    .from(lessonDraftRevisions)
    .where(eq(lessonDraftRevisions.lessonId, lessonId))
    .orderBy(desc(lessonDraftRevisions.savedAt), desc(lessonDraftRevisions.id))
    .limit(KEPT_REVISIONS);
  const keep = newest.map((row) => row.id);
  if (keep.length === 0) return;
  await db
    .delete(lessonDraftRevisions)
    .where(and(eq(lessonDraftRevisions.lessonId, lessonId), notInArray(lessonDraftRevisions.id, keep)));
}

/** The ten saves of one lesson, newest first, for the editor page. */
export async function listRevisions(
  actor: Actor | null,
  lessonId: string,
): Promise<readonly DraftRevisionSummary[]> {
  if (!can(actor, 'lesson:create')) return [];
  const rows = await db
    .select({
      id: lessonDraftRevisions.id,
      source: lessonDraftRevisions.source,
      savedBy: lessonDraftRevisions.savedBy,
      savedAt: lessonDraftRevisions.savedAt,
    })
    .from(lessonDraftRevisions)
    .where(eq(lessonDraftRevisions.lessonId, lessonId))
    .orderBy(desc(lessonDraftRevisions.savedAt), desc(lessonDraftRevisions.id))
    .limit(KEPT_REVISIONS);
  return rows.map((row) => ({
    id: row.id,
    savedBy: row.savedBy,
    savedAt: row.savedAt,
    firstLine: firstLineOf(row.source),
    bytes: row.source.length,
  }));
}

/** One save, with its text, for the restore button. Reading it does not write anything: the
 *  text goes back to the editor and the writer decides whether to save it. */
export async function getRevision(
  actor: Actor | null,
  lessonId: string,
  revisionId: string,
): Promise<DraftRevision | null> {
  if (!can(actor, 'lesson:create')) return null;
  const rows = await db
    .select({
      id: lessonDraftRevisions.id,
      source: lessonDraftRevisions.source,
      savedBy: lessonDraftRevisions.savedBy,
      savedAt: lessonDraftRevisions.savedAt,
    })
    .from(lessonDraftRevisions)
    .where(and(eq(lessonDraftRevisions.lessonId, lessonId), eq(lessonDraftRevisions.id, revisionId)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    source: row.source,
    savedBy: row.savedBy,
    savedAt: row.savedAt,
    firstLine: firstLineOf(row.source),
    bytes: row.source.length,
  };
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const WRITER = 'src/modules/content/revisions.ts';
/** The schema declares the table; the writer owns it. Nothing else may name it. */
const ALLOWED = new Set([WRITER, 'src/db/schema.ts']);
const TABLE_NAME = /lesson_draft_revisions|lessonDraftRevisions/;

/** Files that read or write the revisions table outside the one module that owns it. */
export function revisionReadsOutsideTheEditor(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (ALLOWED.has(file.path)) continue;
    if (TABLE_NAME.test(file.text)) offenders.push(file.path);
  }
  return offenders;
}
