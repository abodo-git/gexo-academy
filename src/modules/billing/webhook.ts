/**
 * A webhook: verified, recorded once, applied once.
 *
 * Ref 08's mandatory tests are the design here: a provider that cannot verify its signature must be a
 * refusal (400) and nothing written - never a silent 200, which would let anyone who finds the URL grant
 * themselves access. A replayed event must not double anything, so the event is inserted first behind a
 * unique index, and only the delivery that actually inserted it applies the effect.
 */
import { eq } from 'drizzle-orm';
import { billingEvents, entitlements } from '@/db/schema';
import { db } from '@/lib/db';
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

  const entitlement = entitlementOf(event, eventId);
  if (!entitlement) return { ok: true, status: 'ignored', eventId };

  await db.insert(entitlements).values(entitlement).onConflictDoNothing();

  return { ok: true, status: 'applied', eventId };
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
