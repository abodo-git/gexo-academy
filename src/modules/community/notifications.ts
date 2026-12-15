/**
 * Notifications: who hears about what.
 *
 * Phase 6's acceptance line ends with «إشعار يعمل» - the person whose answer was accepted learns that it was.
 * The rule is small and pure: a notification goes to the other person, never to the one who acted, and never
 * to nobody. Writing it lives here too, called by `acceptAnswer` in the same piece of work that accepts the
 * answer, so a notification cannot exist for something that did not happen.
 */
import { and, desc, eq, isNull } from 'drizzle-orm';
import { notifications } from '@/db/schema';
import { db } from '@/lib/db';

export type NotificationKind = 'answer-accepted';

export interface NotificationDraft {
  readonly userId: string;
  readonly actorId: string;
  readonly kind: NotificationKind;
}

/** Who to tell, or null when there is nobody to tell: the actor is the recipient, or an id is missing. */
export function notificationDraft(input: {
  readonly actorId: string | null;
  readonly recipientId: string | null;
  readonly kind: NotificationKind;
}): NotificationDraft | null {
  if (!input.actorId || !input.recipientId) return null;
  if (input.actorId === input.recipientId) return null;
  return { userId: input.recipientId, actorId: input.actorId, kind: input.kind };
}

export interface NotificationView {
  readonly id: string;
  readonly kind: string;
  readonly createdAt: Date;
  readonly unread: boolean;
}

/** What this person has, newest first. Reading the list does not mark anything read: marking read is its
 *  own action, and a page that silently clears the list cannot be used to notice what arrived. */
export async function listNotifications(userId: string): Promise<readonly NotificationView[]> {
  const rows = await db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      createdAt: notifications.createdAt,
      readAt: notifications.readAt,
    })
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(20);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    createdAt: row.createdAt,
    unread: row.readAt === null,
  }));
}

/** Write the notification the draft describes. Returns whether a row was written. */
export async function writeNotification(
  draft: NotificationDraft,
  about: { readonly questionId: string; readonly lessonId: string },
): Promise<boolean> {
  const inserted = await db
    .insert(notifications)
    .values({
      userId: draft.userId,
      actorId: draft.actorId,
      kind: draft.kind,
      questionId: about.questionId,
      lessonId: about.lessonId,
      readAt: null,
    })
    .returning({ id: notifications.id });
  return inserted.length > 0;
}

/** Mark one notification read, but only the recipient's own. */
export async function markRead(userId: string, notificationId: string): Promise<boolean> {
  const updated = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(
      and(
        eq(notifications.id, notificationId),
        eq(notifications.userId, userId),
        isNull(notifications.readAt),
      ),
    )
    .returning({ id: notifications.id });
  return updated.length > 0;
}
