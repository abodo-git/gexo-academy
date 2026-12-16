import { describe, expect, it } from 'vitest';
import { fakeBillingAllowed } from '@/modules/billing/provider';

/** The fake provider records a purchase and charges nothing, so it must not exist in production.
 *
 *  A checkout that answers with a pending page while no money moves is the same shape as a magic link written to a
 *  file: the app reports success and the person gets nothing.
 */
describe('the fake billing provider', () => {
  it('is allowed in development and test', () => {
    expect(fakeBillingAllowed({ NODE_ENV: 'development' })).toBe(true);
    expect(fakeBillingAllowed({ NODE_ENV: 'test' })).toBe(true);
  });

  it('is refused in production, where it would charge nobody', () => {
    expect(fakeBillingAllowed({ NODE_ENV: 'production' })).toBe(false);
  });

  it('is allowed in production only where the gate says so explicitly', () => {
    expect(fakeBillingAllowed({ NODE_ENV: 'production', ALLOW_FAKE_BILLING: '1' })).toBe(true);
  });
});
