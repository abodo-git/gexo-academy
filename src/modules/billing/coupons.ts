/**
 * Coupons: the terms, and the one place they are checked.
 *
 * Ref 08 says a coupon is created in the admin and synced with the provider, and that its use is
 * always checked on the server. This module is that check. The provider is told the code only after
 * it has passed here, so a code the provider has never heard of never becomes its problem, and a
 * discount we cannot honour never becomes a charge the learner did not expect.
 *
 * The group discount is a coupon, not a second pricing rule: a group of five is a code the owner
 * issues, with a percentage and a redemption limit, and the subscribe page's FAQ says so instead of
 * promising a discount the code has no way to apply.
 *
 * The redemption count is read here and written when a payment actually lands - not at checkout. The
 * fake provider never reports a payment, so a counter incremented at checkout would be a number that
 * no money ever moved for; it lands with the first live provider, in the same handler that records
 * the payment.
 */
import { desc, eq } from 'drizzle-orm';
import { coupons } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can } from '@/lib/policy';

export interface CouponTerms {
  readonly code: string;
  readonly percentOff: number | null;
  readonly amountOffMinor: number | null;
  readonly maxRedemptions: number | null;
  readonly redemptions: number;
  readonly expiresAt: Date | null;
}

export type CouponRefusal = 'coupon-invalid' | 'coupon-expired' | 'coupon-exhausted';

/** Why a coupon cannot be used, or null when it can. Pure: the caller reads the row, this decides. */
export function couponRefusal(coupon: CouponTerms | null, now: Date): CouponRefusal | null {
  if (!coupon) return 'coupon-invalid';
  if (coupon.expiresAt !== null && coupon.expiresAt.getTime() <= now.getTime()) return 'coupon-expired';
  if (coupon.maxRedemptions !== null && coupon.redemptions >= coupon.maxRedemptions)
    return 'coupon-exhausted';
  return null;
}

/** What the learner pays with the coupon applied, in minor units.
 *
 *  Never below zero: a discount larger than the price makes the price free, not negative, because a
 *  negative amount is a refund the provider would refuse or, worse, honour. Rounded down, so the
 *  learner is never charged a fraction more than the percentage says. */
export function discountedMinor(amountMinor: number, coupon: CouponTerms): number {
  const off =
    coupon.percentOff !== null
      ? Math.floor((amountMinor * coupon.percentOff) / 100)
      : (coupon.amountOffMinor ?? 0);
  return Math.max(0, amountMinor - off);
}

export async function loadCoupon(code: string): Promise<CouponTerms | null> {
  const rows = await db
    .select({
      code: coupons.code,
      percentOff: coupons.percentOff,
      amountOffMinor: coupons.amountOffMinor,
      maxRedemptions: coupons.maxRedemptions,
      redemptions: coupons.redemptions,
      expiresAt: coupons.expiresAt,
    })
    .from(coupons)
    .where(eq(coupons.code, code.trim().toUpperCase()))
    .limit(1);
  return rows[0] ?? null;
}

export interface CouponDraft {
  readonly code: string;
  readonly percentOff: number | null;
  readonly amountOffMinor: number | null;
  readonly currency: string | null;
  readonly maxRedemptions: number | null;
}

export type CouponDraftRefusal =
  | 'code-missing'
  | 'value-missing'
  | 'value-both'
  | 'percent-range'
  | 'amount-range'
  | 'currency-missing'
  | 'limit-range';

export type CouponDraftResult =
  | { readonly ok: true; readonly draft: CouponDraft }
  | { readonly ok: false; readonly reason: CouponDraftRefusal };

const CODE = /^[A-Z0-9][A-Z0-9-]{1,23}$/;

/** What the form on the pricing page accepts, decided without a database.
 *
 *  One of a percentage or an amount, never both - the table has a column for each and a row with both
 *  would make which one applies a matter of reading order. A percentage is 1-100 (a 0% coupon is a
 *  coupon that does nothing, and 100% is a free plan, which is a grant, not a discount). An amount needs
 *  the currency it is in. A code is normalised to upper case with no spaces, because the learner types
 *  it by hand. */
export function couponDraft(raw: {
  readonly code: string;
  readonly percentOff?: string;
  readonly amountOffMinor?: string;
  readonly currency?: string;
  readonly maxRedemptions?: string;
}): CouponDraftResult {
  const code = raw.code.trim().toUpperCase().replace(/\s+/g, '-');
  if (!CODE.test(code)) return { ok: false, reason: 'code-missing' };

  const percentText = (raw.percentOff ?? '').trim();
  const amountText = (raw.amountOffMinor ?? '').trim();
  if (percentText && amountText) return { ok: false, reason: 'value-both' };
  if (!percentText && !amountText) return { ok: false, reason: 'value-missing' };

  const limitText = (raw.maxRedemptions ?? '').trim();
  let maxRedemptions: number | null = null;
  if (limitText) {
    const limit = Number(limitText);
    if (!Number.isInteger(limit) || limit < 1) return { ok: false, reason: 'limit-range' };
    maxRedemptions = limit;
  }

  if (percentText) {
    const percent = Number(percentText);
    if (!Number.isInteger(percent) || percent < 1 || percent > 100)
      return { ok: false, reason: 'percent-range' };
    return {
      ok: true,
      draft: { code, percentOff: percent, amountOffMinor: null, currency: null, maxRedemptions },
    };
  }

  const amount = Number(amountText);
  if (!Number.isInteger(amount) || amount < 1) return { ok: false, reason: 'amount-range' };
  const currency = (raw.currency ?? '').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return { ok: false, reason: 'currency-missing' };
  return { ok: true, draft: { code, percentOff: null, amountOffMinor: amount, currency, maxRedemptions } };
}

export type CreateCouponResult =
  | { readonly ok: true; readonly code: string }
  | { readonly ok: false; readonly reason: CouponDraftRefusal | 'not-allowed' | 'exists' };

/** Issue a coupon. The guard is the same action the pricing page uses, and the insert is the check:
 *  a duplicate code is answered by the unique index rather than by a read that can lose a race. */
export async function createCoupon(
  actor: Actor | null,
  raw: Parameters<typeof couponDraft>[0],
): Promise<CreateCouponResult> {
  if (!can(actor, 'price:manage')) return { ok: false, reason: 'not-allowed' };
  const parsed = couponDraft(raw);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  const inserted = await db
    .insert(coupons)
    .values({
      code: parsed.draft.code,
      percentOff: parsed.draft.percentOff,
      amountOffMinor: parsed.draft.amountOffMinor,
      currency: parsed.draft.currency,
      maxRedemptions: parsed.draft.maxRedemptions,
    })
    .onConflictDoNothing()
    .returning({ code: coupons.code });
  if (inserted.length === 0) return { ok: false, reason: 'exists' };
  return { ok: true, code: inserted[0]?.code ?? parsed.draft.code };
}

/** The coupons the owner has issued, newest first, with what is left of each limit. */
export async function listIssuedCoupons(): Promise<
  readonly {
    code: string;
    percentOff: number | null;
    amountOffMinor: number | null;
    currency: string | null;
    maxRedemptions: number | null;
    redemptions: number;
    expiresAt: Date | null;
  }[]
> {
  return db
    .select({
      code: coupons.code,
      percentOff: coupons.percentOff,
      amountOffMinor: coupons.amountOffMinor,
      currency: coupons.currency,
      maxRedemptions: coupons.maxRedemptions,
      redemptions: coupons.redemptions,
      expiresAt: coupons.expiresAt,
    })
    .from(coupons)
    .orderBy(desc(coupons.createdAt));
}
