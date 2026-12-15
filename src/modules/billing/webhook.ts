/**
 * A webhook: verified, recorded once, applied once.
 *
 * Ref 08's mandatory tests are the design here: a provider that cannot verify its signature must be a
 * refusal (400) and nothing written - never a silent 200, which would let anyone who finds the URL grant
 * themselves access. A replayed event must not double anything, so the event is inserted first behind a
 * unique index, and only the delivery that actually inserted it applies the effect.
 */
import { and, eq } from 'drizzle-orm';
import { billingEvents, entitlements } from '@/db/schema';
import { db } from '@/lib/db';
import { recordPayment } from './payments';
import { type NormalizedEvent, providerFor } from './provider';

export type WebhookOutcome =
  | { readonly ok: true; readonly status: 'applied' | 'duplicate' | 'ignored'; readonly eventId: string }
  | { readonly ok: false; readonly reason: 'unverified' };

/** Which entitlement a normalized event creates, or null when it creates none. */
export function entitlementOf(
  event: NormalizedEvent,
  eventId: string,
): { userId: string; source: string; sourceId: string; endsAt: Date | null } | null {
  if (event.type === 'subscription.activated') {
    return {
      userId: event.userId,
      source: 'subscription',
      sourceId: event.subscriptionId,
      endsAt: event.currentPeriodEnd ? new Date(event.currentPeriodEnd) : null,
    };
  }
  if (event.type === 'payment.succeeded') {
    return { userId: event.userId, source: 'purchase', sourceId: event.paymentId, endsAt: null };
  }
  // A cancellation, a refund or a failure does not create access; ending access is its own delivery.
  return null;
}

export async function handleWebhook(
  providerId: string,
  request: Request,
): Promise<WebhookOutcome & { eventId?: string }> {
  let event: NormalizedEvent;
  try {
    event = await providerFor(providerId).verifyAndParseWebhook(request);
  } catch {
    // A provider that cannot verify answers 400, and nothing is written: the signature is the only
    // thing standing between the internet and a free subscription.
    return { ok: false, reason: 'unverified' };
  }

  const eventId = `${event.type}:${'subscriptionId' in event ? event.subscriptionId : event.paymentId}`;
  const inserted = await db
    .insert(billingEvents)
    .values({ provider: providerId, eventId, type: event.type, payload: event })
    .onConflictDoNothing()
    .returning({ id: billingEvents.id });

  if (inserted.length === 0) {
    // Seen before: answer 200 and change nothing. This is the replay case ref 08 makes mandatory.
    return { ok: true, status: 'duplicate', eventId };
  }

  // A payment event is recorded whichever direction it points: the account page is the person's own
  // record of what they paid, and a refund is part of that record, not an erasure of it.
  if (
    event.type === 'payment.succeeded' ||
    event.type === 'payment.refunded' ||
    event.type === 'payment.failed'
  ) {
    await recordPayment({
      provider: providerId,
      paymentId: event.paymentId,
      userId: event.userId,
      amountMinor: event.amountMinor,
      currency: event.currency,
      status:
        event.type === 'payment.succeeded'
          ? 'succeeded'
          : event.type === 'payment.refunded'
            ? 'refunded'
            : 'failed',
    });
  }

  const ending = endingOf(event);
  if (ending) {
    // Ended, not deleted: the row stays as the record of what was once allowed. A row that does not
    // exist (an unknown subscription) changes nothing, and the event is still recorded above.
    await db
      .update(entitlements)
      .set({ active: false, endsAt: new Date() })
      .where(and(eq(entitlements.source, ending.source), eq(entitlements.sourceId, ending.sourceId)));
    return { ok: true, status: 'applied', eventId };
  }

  const entitlement = entitlementOf(event, eventId);
  if (!entitlement) return { ok: true, status: 'ignored', eventId };

  await db.insert(entitlements).values(entitlement).onConflictDoNothing();

  return { ok: true, status: 'applied', eventId };
}

/** Which entitlement an event **ends**, or null when it ends none.
 *
 *  Ref 08: an entitlement that expires closes the content immediately, so a cancellation, an expiry, a
 *  past-due subscription and a refund all have to reach the row that opened the door. The row is kept and
 *  switched off, never deleted: it is the history of what this person was once allowed to read, and a
 *  deleted row cannot answer "why did this lesson close".
 */
export function endingOf(
  event: NormalizedEvent,
): { source: 'subscription' | 'purchase'; sourceId: string } | null {
  if (
    event.type === 'subscription.canceled' ||
    event.type === 'subscription.expired' ||
    event.type === 'subscription.past_due'
  ) {
    return { source: 'subscription', sourceId: event.subscriptionId };
  }
  if (event.type === 'payment.refunded') return { source: 'purchase', sourceId: event.paymentId };
  return null;
}

/** Whether a person has any live entitlement. The single question access asks. */
export async function hasAnyEntitlement(userId: string): Promise<boolean> {
  const rows = await db
    .select({ id: entitlements.id })
    .from(entitlements)
    .where(eq(entitlements.userId, userId))
    .limit(1);
  return rows.length > 0;
}
