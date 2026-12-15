/** The money rules from ref 08, tested without a database: integers in the minor unit, ISO currencies,
 *  and a coupon that is a percentage **or** an amount - never both, never neither. */
import { describe, expect, it } from 'vitest';
import { checkCoupon, checkMoney, formatMoney } from '@/modules/billing/pricing';

describe('a price', () => {
  it('is an integer in the minor unit', () => {
    expect(checkMoney(19900, 'EGP')).toBeNull();
    expect(checkMoney(199.5, 'EGP')).toBe('not-an-integer');
    expect(checkMoney(0, 'EGP')).toBe('not-positive');
    expect(checkMoney(-100, 'EGP')).toBe('not-positive');
  });

  it('is in a currency this build sells in', () => {
    expect(checkMoney(1000, 'EGP')).toBeNull();
    expect(checkMoney(1000, 'eur')).toBe('bad-currency');
    expect(checkMoney(1000, 'EURO')).toBe('bad-currency');
  });

  it('refuses a number large enough to be a typo', () => {
    expect(checkMoney(10_000_001, 'USD')).toBe('too-large');
  });

  it('prints from the integer, never from a float', () => {
    expect(formatMoney(19900, 'EGP')).toBe('199.00 EGP');
    expect(formatMoney(5, 'USD')).toBe('0.05 USD');
    expect(formatMoney(100, 'SAR')).toBe('1.00 SAR');
  });
});

describe('a coupon', () => {
  it('is a percentage or an amount, never both', () => {
    expect(checkCoupon({ code: 'LAUNCH', percentOff: 20 })).toBeNull();
    expect(checkCoupon({ code: 'LAUNCH', amountOffMinor: 5000, currency: 'EGP' })).toBeNull();
    expect(checkCoupon({ code: 'LAUNCH', percentOff: 20, amountOffMinor: 5000, currency: 'EGP' })).toBe(
      'both',
    );
    expect(checkCoupon({ code: 'LAUNCH' })).toBe('neither');
  });

  it('keeps a percentage between 1 and 100', () => {
    expect(checkCoupon({ code: 'HALF', percentOff: 0 })).toBe('percent-range');
    expect(checkCoupon({ code: 'HALF', percentOff: 101 })).toBe('percent-range');
    expect(checkCoupon({ code: 'HALF', percentOff: 100 })).toBeNull();
  });

  it('needs an amount that is real money in a real currency', () => {
    expect(checkCoupon({ code: 'GIFT', amountOffMinor: 0, currency: 'EGP' })).toBe('amount-invalid');
    expect(checkCoupon({ code: 'GIFT', amountOffMinor: 500, currency: 'XYZ' })).toBe('amount-invalid');
  });

  it('needs a code a person can type', () => {
    expect(checkCoupon({ code: 'ab', percentOff: 10 })).toBe('empty-code');
    expect(checkCoupon({ code: 'launch code', percentOff: 10 })).toBe('empty-code');
  });
});
