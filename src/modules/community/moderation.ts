/**
 * Hiding a question or an answer.
 *
 * The reader already respects `hidden`: a hidden row is left out for everyone but its author. This is the
 * writer, and the rule for who may use it. Two refusals matter:
 *
 * - a person may not hide their own row. Hiding is for taking something out of everyone else's view; if its
 *   author could do it, a downvoted answer could be made to disappear instead of answered, and the votes
 *   would stop meaning anything;
 * - a visitor may not hide anything. Moderation is a signed-in act by someone the roles matrix already trusts
 *   with `admin:access` - the same people who review proofs.
 *
 * Every hide is recorded in the audit log at the point it happens, with the reason, so "who took it down and
 * why" is a row rather than a memory.
 */
import { eq } from 'drizzle-orm';
import { lessonQuestions } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';
import { recordAudit } from '@/modules/admin/audit';

export type ModerationRefusal = 'not-signed-in' | 'not-allowed' | 'own-row' | 'missing';

/** Who may hide a row. Pure, so the three refusals are tested without a database. */
export function moderationRefusal(input: {
  readonly actor: Actor | null;
  readonly isAuthor: boolean;
}): ModerationRefusal | null {
  if (!input.actor) return 'not-signed-in';
  if (input.isAuthor) return 'own-row';
  if (!can(input.actor, 'admin:access')) return 'not-allowed';
  return null;
}

export interface ModerationResult {
  readonly ok: boolean;
  readonly reason?: ModerationRefusal;
}

/** Hide or restore one question or answer, and record it. */
export async function setHidden(
  actor: Actor | null,
  rowId: string,
  hidden: boolean,
  reason: string,
): Promise<ModerationResult> {
  const rows = await db
    .select({
      userId: lessonQuestions.userId,
      body: lessonQuestions.body,
      parentId: lessonQuestions.parentId,
    })
    .from(lessonQuestions)
    .where(eq(lessonQuestions.id, rowId))
    .limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'missing' };

  const refused = moderationRefusal({ actor, isAuthor: actor?.id === row.userId });
  if (refused) return { ok: false, reason: refused };

  await db.update(lessonQuestions).set({ hidden }).where(eq(lessonQuestions.id, rowId));
  await recordAudit(actor, {
    action: hidden ? 'question.hidden' : 'question.restored',
    entityId: rowId,
    // The line a person reads. The body is quoted at a length that identifies it without copying a paragraph
    // into the log: the log is for who and why, not for a second copy of what was said.
    summary: `${hidden ? 'hid' : 'restored'} ${row.parentId ? 'an answer' : 'a question'}: ${row.body.slice(0, 60)}`,
    detail: { reason: reason.slice(0, 200), hidden },
  });
  return { ok: true };
}
