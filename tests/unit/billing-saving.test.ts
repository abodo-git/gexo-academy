/** The yearly saving is computed from the stored integers, never written by hand, and it refuses to
 *  invent a number when there is nothing honest to compare. */
import { describe, expect, it } from 'vitest';
import { yearlySavingPercent } from '@/modules/billing/pricing';

describe('the yearly saving', () => {
  it('is the share of twelve monthly payments the yearly price gives back', () => {
    // 199.00 x 12 = 2388.00 against 1990.00: 16.67% → 17.
    expect(yearlySavingPercent({ amountMinor: 19900 }, { amountMinor: 199000 })).toBe(17);
  });

  it('is null when there is no monthly price to compare against', () => {
    expect(yearlySavingPercent(undefined, { amountMinor: 199000 })).toBeNull();
  });

  it('is null when the yearly price is not cheaper', () => {
    expect(yearlySavingPercent({ amountMinor: 10000 }, { amountMinor: 120000 })).toBeNull();
    expect(yearlySavingPercent({ amountMinor: 10000 }, { amountMinor: 150000 })).toBeNull();
  });
});
