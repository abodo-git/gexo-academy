/** A coupon's terms decide three things: whether it can be used, what it takes off, and never a
 *  negative price. All three are pure, so they are tested without a database. */
import { describe, expect, it } from 'vitest';
import { type CouponTerms, couponDraft, couponRefusal, discountedMinor } from '@/modules/billing/coupons';

const NOW = new Date('2026-12-15T12:00:00Z');

function terms(overrides: Partial<CouponTerms> = {}): CouponTerms {
  return {
    code: 'GROUP5',
    percentOff: 20,
    amountOffMinor: null,
    maxRedemptions: null,
    redemptions: 0,
    expiresAt: null,
    ...overrides,
  };
}

describe('a coupon', () => {
  it('is refused when the code does not exist', () => {
    expect(couponRefusal(null, NOW)).toBe('coupon-invalid');
  });

  it('is refused once it has expired, at the instant it expires', () => {
    expect(couponRefusal(terms({ expiresAt: new Date('2026-12-15T11:59:59Z') }), NOW)).toBe('coupon-expired');
    expect(couponRefusal(terms({ expiresAt: NOW }), NOW)).toBe('coupon-expired');
    expect(couponRefusal(terms({ expiresAt: new Date('2026-12-15T12:00:01Z') }), NOW)).toBeNull();
  });

  it('is refused when its redemptions are spent', () => {
    expect(couponRefusal(terms({ maxRedemptions: 5, redemptions: 5 }), NOW)).toBe('coupon-exhausted');
    expect(couponRefusal(terms({ maxRedemptions: 5, redemptions: 4 }), NOW)).toBeNull();
  });

  it('has no limit when the limit is null', () => {
    expect(couponRefusal(terms({ redemptions: 9_999 }), NOW)).toBeNull();
  });

  it('takes a percentage off, rounded down, in minor units', () => {
    expect(discountedMinor(19_900, terms({ percentOff: 20 }))).toBe(15_920);
    // 33% of 19_900 is 6_567 exactly; of 19_901 it is 6_567.33, so the learner pays the ceil of the
    // remainder rather than a fraction under it.
    expect(discountedMinor(19_901, terms({ percentOff: 33 }))).toBe(13_334);
  });

  it('takes a fixed amount off, and never below zero', () => {
    expect(discountedMinor(19_900, terms({ percentOff: null, amountOffMinor: 5_000 }))).toBe(14_900);
    expect(discountedMinor(19_900, terms({ percentOff: null, amountOffMinor: 99_000 }))).toBe(0);
  });

  it('gives the price back when it has neither term, rather than a wrong discount', () => {
    expect(discountedMinor(19_900, terms({ percentOff: null, amountOffMinor: null }))).toBe(19_900);
  });
});

describe('the coupon form', () => {
  it('normalises the code a person typed', () => {
    const parsed = couponDraft({ code: ' group five ', percentOff: '20' });
    expect(parsed.ok && parsed.draft.code).toBe('GROUP-FIVE');
  });

  it('refuses both a percentage and an amount', () => {
    expect(couponDraft({ code: 'X1', percentOff: '20', amountOffMinor: '500', currency: 'EGP' })).toEqual({
      ok: false,
      reason: 'value-both',
    });
  });

  it('refuses neither', () => {
    expect(couponDraft({ code: 'X1' })).toEqual({ ok: false, reason: 'value-missing' });
  });

  it('keeps a percentage between 1 and 100', () => {
    expect(couponDraft({ code: 'X1', percentOff: '0' })).toEqual({ ok: false, reason: 'percent-range' });
    expect(couponDraft({ code: 'X1', percentOff: '101' })).toEqual({ ok: false, reason: 'percent-range' });
    expect(couponDraft({ code: 'X1', percentOff: '100' }).ok).toBe(true);
  });

  it('needs a currency for an amount, and a positive one', () => {
    expect(couponDraft({ code: 'X1', amountOffMinor: '5000' })).toEqual({
      ok: false,
      reason: 'currency-missing',
    });
    expect(couponDraft({ code: 'X1', amountOffMinor: '0', currency: 'EGP' })).toEqual({
      ok: false,
      reason: 'amount-range',
    });
    const ok = couponDraft({ code: 'X1', amountOffMinor: '5000', currency: 'egp', maxRedemptions: '5' });
    expect(ok.ok && ok.draft).toMatchObject({ amountOffMinor: 5_000, currency: 'EGP', maxRedemptions: 5 });
  });

  it('refuses a limit that is not a positive whole number', () => {
    expect(couponDraft({ code: 'X1', percentOff: '10', maxRedemptions: '0' })).toEqual({
      ok: false,
      reason: 'limit-range',
    });
    expect(couponDraft({ code: 'X1', percentOff: '10', maxRedemptions: '1.5' })).toEqual({
      ok: false,
      reason: 'limit-range',
    });
  });

  it('refuses a code that is not a code', () => {
    expect(couponDraft({ code: '!', percentOff: '10' })).toEqual({ ok: false, reason: 'code-missing' });
    expect(couponDraft({ code: '', percentOff: '10' })).toEqual({ ok: false, reason: 'code-missing' });
  });
});
