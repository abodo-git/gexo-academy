/**
 * What a price and a coupon are allowed to be.
 *
 * Ref 08 is explicit about the shape: amounts are integers in the minor unit (piastres, cents) and
 * never a float, a currency is an ISO 4217 code, and a coupon is a percentage **or** an amount, never
 * both - a coupon with both is a discount nobody can predict, and it would be applied twice by
 * whichever code read it first.
 *
 * The validators are pure so the rules are tested without a database; the queries are the thin part.
 */
import { desc, eq } from 'drizzle-orm';
import { coupons, prices, products } from '@/db/schema';
import { db } from '@/lib/db';

export type MoneyRefusal = 'not-an-integer' | 'not-positive' | 'bad-currency' | 'too-large';

export interface Money {
  readonly amountMinor: number;
  readonly currency: string;
}

/** The currency codes this build sells in, from ref 08's list. A new one is a deliberate change. */
export const CURRENCIES = ['EGP', 'SAR', 'AED', 'USD'] as const;

export function checkMoney(amountMinor: number, currency: string): MoneyRefusal | null {
  if (!Number.isInteger(amountMinor)) return 'not-an-integer';
  if (amountMinor <= 0) return 'not-positive';
  // 10,000,000 minor units is 100,000 in a two-decimal currency: a price above it is a typo.
  if (amountMinor > 10_000_000) return 'too-large';
  if (!(CURRENCIES as readonly string[]).includes(currency)) return 'bad-currency';
  return null;
}

export type CouponRefusal = 'both' | 'neither' | 'percent-range' | 'amount-invalid' | 'empty-code';

export interface CouponInput {
  readonly code: string;
  readonly percentOff?: number;
  readonly amountOffMinor?: number;
  readonly currency?: string;
}

export function checkCoupon(input: CouponInput): CouponRefusal | null {
  if (!/^[A-Z0-9-]{3,24}$/.test(input.code)) return 'empty-code';
  const hasPercent = input.percentOff !== undefined;
  const hasAmount = input.amountOffMinor !== undefined;
  if (hasPercent && hasAmount) return 'both';
  if (!hasPercent && !hasAmount) return 'neither';
  if (hasPercent) {
    const percent = input.percentOff ?? 0;
    if (!Number.isInteger(percent) || percent < 1 || percent > 100) return 'percent-range';
    return null;
  }
  const amount = input.amountOffMinor ?? 0;
  if (checkMoney(amount, input.currency ?? '') !== null) return 'amount-invalid';
  return null;
}

export interface ProductWithPrices {
  readonly slug: string;
  readonly title: string;
  readonly kind: string;
  readonly active: boolean;
  readonly prices: readonly {
    readonly id: string;
    readonly currency: string;
    readonly amountMinor: number;
    readonly interval: string;
  }[];
}

/** Every product with its prices, in two queries, newest first. */
export async function listPricing(): Promise<readonly ProductWithPrices[]> {
  const rows = await db
    .select({
      id: products.id,
      slug: products.slug,
      title: products.title,
      kind: products.kind,
      active: products.active,
    })
    .from(products)
    .orderBy(desc(products.createdAt));
  const priceRows = await db
    .select({
      id: prices.id,
      productId: prices.productId,
      currency: prices.currency,
      amountMinor: prices.amountMinor,
      interval: prices.interval,
    })
    .from(prices)
    .orderBy(prices.currency, prices.interval);

  return rows.map((product) => ({
    slug: product.slug,
    title: product.title,
    kind: product.kind,
    active: product.active,
    prices: priceRows
      .filter((price) => price.productId === product.id)
      .map((price) => ({
        id: price.id,
        currency: price.currency,
        amountMinor: price.amountMinor,
        interval: price.interval,
      })),
  }));
}

export async function listCoupons(): Promise<
  readonly {
    code: string;
    percentOff: number | null;
    amountOffMinor: number | null;
    currency: string | null;
  }[]
> {
  return db
    .select({
      code: coupons.code,
      percentOff: coupons.percentOff,
      amountOffMinor: coupons.amountOffMinor,
      currency: coupons.currency,
    })
    .from(coupons)
    .orderBy(desc(coupons.createdAt));
}

/** 19900 → «199.00»: the display of a minor-unit integer, without floating point anywhere. */
export function formatMoney(amountMinor: number, currency: string): string {
  const whole = Math.trunc(amountMinor / 100);
  const fraction = Math.abs(amountMinor % 100)
    .toString()
    .padStart(2, '0');
  return `${whole}.${fraction} ${currency}`;
}

export async function findProduct(slug: string): Promise<{ id: string; title: string } | null> {
  const rows = await db
    .select({ id: products.id, title: products.title })
    .from(products)
    .where(eq(products.slug, slug))
    .limit(1);
  return rows[0] ?? null;
}

/** How much the yearly price saves against twelve months, as a whole percentage, from the integers.
 *
 *  Ref 08 asks the yearly plan to show the saving «كنسبة تحسب آليًا»: computed from the stored minor
 *  units, never written by hand, and null when there is nothing honest to compare (no monthly price, or
 *  a yearly one that is not cheaper). */
export function yearlySavingPercent(
  monthly: { amountMinor: number } | undefined,
  yearly: { amountMinor: number } | undefined,
): number | null {
  if (!monthly || !yearly) return null;
  const twelve = monthly.amountMinor * 12;
  if (twelve <= 0 || yearly.amountMinor >= twelve) return null;
  return Math.round(((twelve - yearly.amountMinor) / twelve) * 100);
}
