/** A payment's state only moves the way money moves: a refund wins, and a late failure cannot unpick a
 *  payment that already succeeded. */
import { describe, expect, it } from 'vitest';
import { nextPaymentStatus } from '@/modules/billing/payments';

describe('a payment status', () => {
  it('starts as whatever the first event said', () => {
    expect(nextPaymentStatus(null, 'succeeded')).toBe('succeeded');
    expect(nextPaymentStatus(null, 'failed')).toBe('failed');
  });

  it('becomes refunded and stays refunded', () => {
    expect(nextPaymentStatus('succeeded', 'refunded')).toBe('refunded');
    expect(nextPaymentStatus('refunded', 'succeeded')).toBe('refunded');
  });

  it('does not let a late failure unpick a payment that succeeded', () => {
    expect(nextPaymentStatus('succeeded', 'failed')).toBe('succeeded');
    expect(nextPaymentStatus('failed', 'succeeded')).toBe('succeeded');
  });
});
