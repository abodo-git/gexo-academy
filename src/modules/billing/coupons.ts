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
import { eq } from 'drizzle-orm';
import { coupons } from '@/db/schema';
import { db } from '@/lib/db';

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
