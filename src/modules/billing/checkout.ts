/**
 * Starting a checkout: what we refuse, and what we hand the provider.
 *
 * The refusals are pure and tested without a database - an inactive price, a price whose product is
 * inactive, a price that does not exist. The charge itself happens at the provider, on a hosted page:
 * nothing here sees a card, and nothing here grants access. Access comes from the webhook, later.
 */
import { eq } from 'drizzle-orm';
import { prices, products } from '@/db/schema';
import { db } from '@/lib/db';
import { type CouponRefusal, couponRefusal, discountedMinor, loadCoupon } from './coupons';
import type { BillingProvider, CheckoutInput } from './provider';

export type CheckoutRefusal = 'price-inactive' | 'product-inactive' | CouponRefusal;

export interface PriceContext {
  readonly priceActive: boolean;
  readonly productActive: boolean;
}

export function checkoutRefusal(context: PriceContext): CheckoutRefusal | null {
  if (!context.priceActive) return 'price-inactive';
  if (!context.productActive) return 'product-inactive';
  return null;
}

export interface PriceRow extends PriceContext {
  readonly id: string;
  readonly currency: string;
  readonly amountMinor: number;
  readonly interval: string;
}

export async function loadPrice(priceId: string): Promise<PriceRow | null> {
  const rows = await db
    .select({
      id: prices.id,
      currency: prices.currency,
      amountMinor: prices.amountMinor,
      interval: prices.interval,
      priceActive: prices.active,
      productActive: products.active,
    })
    .from(prices)
    .innerJoin(products, eq(products.id, prices.productId))
    .where(eq(prices.id, priceId))
    .limit(1);
  return rows[0] ?? null;
}

export type CheckoutOutcome =
  | { readonly ok: true; readonly url: string; readonly price: PriceRow; readonly amountMinor: number }
  | { readonly ok: false; readonly reason: 'missing' | CheckoutRefusal };

/** Ask the provider for a hosted checkout for one price. No card data, no entitlement, no charge. */
export async function startCheckout(
  provider: BillingProvider,
  input: { readonly userId: string; readonly priceId: string; readonly couponCode?: string },
  urls: { readonly successUrl: string; readonly cancelUrl: string },
): Promise<CheckoutOutcome> {
  const price = await loadPrice(input.priceId);
  if (!price) return { ok: false, reason: 'missing' };
  const refusal = checkoutRefusal(price);
  if (refusal) return { ok: false, reason: refusal };

  // A coupon is checked here, before the provider hears about it: ref 08 says its use is always
  // verified on the server, and a code the provider is told about is one it may honour.
  let amountMinor = price.amountMinor;
  let couponCode: string | undefined;
  if (input.couponCode) {
    const coupon = await loadCoupon(input.couponCode);
    const refused = couponRefusal(coupon, new Date());
    if (refused || !coupon) return { ok: false, reason: refused ?? 'coupon-invalid' };
    amountMinor = discountedMinor(price.amountMinor, coupon);
    couponCode = coupon.code;
  }

  const checkout: CheckoutInput = {
    userId: input.userId,
    priceId: price.id,
    amountMinor,
    currency: price.currency,
    ...(couponCode ? { couponCode } : {}),
    successUrl: urls.successUrl,
    cancelUrl: urls.cancelUrl,
  };
  const { url } = await provider.createCheckout(checkout);
  return { ok: true, url, price, amountMinor };
}
