/**
 * Payments as the learner sees them, and the one rule that changes a payment's state.
 *
 * An invoice is a row plus the provider's receipt, not a PDF we generate: the provider is the authority
 * on what was charged, and a second document would be a weaker copy of it. What the row adds is the
 * person it belongs to and the price it paid, which is what the account page needs.
 */
import { desc, eq } from 'drizzle-orm';
import { payments } from '@/db/schema';
import { db } from '@/lib/db';

export type PaymentStatus = 'succeeded' | 'refunded' | 'failed';

/** What a status becomes when a later event names the same payment.
 *
 *  A refund moves a payment to `refunded`; a failure only applies to a payment that never succeeded, so a
 *  late `payment.failed` for something already paid cannot rewrite history. Everything else keeps what
 *  it was. */
export function nextPaymentStatus(current: PaymentStatus | null, incoming: PaymentStatus): PaymentStatus {
  if (current === null) return incoming;
  if (current === 'refunded') return 'refunded';
  if (incoming === 'refunded') return 'refunded';
  if (current === 'succeeded' && incoming === 'failed') return 'succeeded';
  return incoming;
}

export interface PaymentRow {
  readonly paymentId: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly status: PaymentStatus;
  readonly createdAt: Date;
}

/** This person's payments, newest first. Scoped by the session's own address, never by a parameter. */
export async function listPayments(userId: string): Promise<readonly PaymentRow[]> {
  return db
    .select({
      paymentId: payments.paymentId,
      amountMinor: payments.amountMinor,
      currency: payments.currency,
      status: payments.status,
      createdAt: payments.createdAt,
    })
    .from(payments)
    .where(eq(payments.userId, userId))
    .orderBy(desc(payments.createdAt));
}

/** Record a payment the provider reported, keeping the state rule above. */
export async function recordPayment(input: {
  readonly provider: string;
  readonly paymentId: string;
  readonly userId: string;
  readonly amountMinor: number;
  readonly currency: string;
  readonly status: PaymentStatus;
  readonly priceId?: string;
}): Promise<void> {
  const existing = await db
    .select({ status: payments.status })
    .from(payments)
    .where(eq(payments.paymentId, input.paymentId))
    .limit(1);
  const status = nextPaymentStatus((existing[0]?.status as PaymentStatus | undefined) ?? null, input.status);

  await db
    .insert(payments)
    .values({
      provider: input.provider,
      paymentId: input.paymentId,
      userId: input.userId,
      amountMinor: input.amountMinor,
      currency: input.currency,
      status,
      priceId: input.priceId ?? null,
    })
    .onConflictDoUpdate({
      target: [payments.provider, payments.paymentId],
      set: { status },
    });
}
