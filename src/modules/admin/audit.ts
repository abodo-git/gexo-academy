/**
 * The audit log: one writer, and a reader only an admin or an owner may call.
 *
 * `references/07` asks for a row for every administrative change - who, when, what changed - and
 * for the log to be readable by `admin` and `owner`. The rows hold a line a person can read and
 * the ids involved; they never hold the lesson's text, so opening the log cannot leak a draft.
 *
 * The writer is called at the point where the change happens (publication, roles), not from a
 * page: a change made by a direct API call is recorded by the same line that makes it.
 */
import { desc } from 'drizzle-orm';
import { auditLog } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

export interface AuditEntry {
  readonly action: string;
  readonly entityId: string | null;
  readonly summary: string;
  readonly detail?: Record<string, unknown>;
}

export interface AuditRow extends AuditEntry {
  readonly id: string;
  readonly actorEmail: string;
  readonly createdAt: Date;
}

/** Record one change. Called by the writer of the fact, with the person who asked for it. */
export async function recordAudit(actor: Actor | null, entry: AuditEntry): Promise<void> {
  await db.insert(auditLog).values({
    actorId: actor?.id ?? null,
    // A change nobody signed for is still a change: it is recorded as such rather than dropped.
    actorEmail: actor?.email ?? 'system',
    action: entry.action,
    entityId: entry.entityId,
    summary: entry.summary,
    detail: entry.detail ?? null,
  });
}

/** The newest rows, for the page `admin` and `owner` share. */
export async function listAudit(actor: Actor | null, limit = 100): Promise<readonly AuditRow[]> {
  if (!can(actor, 'audit:read')) return [];
  const rows = await db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(limit);
  return rows.map((row) => ({
    id: row.id,
    actorEmail: row.actorEmail,
    action: row.action,
    entityId: row.entityId,
    summary: row.summary,
    detail: (row.detail as Record<string, unknown> | null) ?? undefined,
    createdAt: row.createdAt,
  }));
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const WRITER = 'src/modules/admin/audit.ts';
/** The guard's own file holds the pattern it searches for, so it is on its own allow list; the
 *  test asserts that file contains no insert of its own beyond the writer above. */
const ALLOWED = new Set([WRITER, 'src/db/schema.ts']);
const WRITE = /insert\(auditLog\)|\.values\(\s*\{[^}]*action:/;

export function auditWritesOutsideTheWriter(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (ALLOWED.has(file.path)) continue;
    if (WRITE.test(file.text)) offenders.push(file.path);
  }
  return offenders;
}
