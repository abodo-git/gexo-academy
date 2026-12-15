/** The webhook rules ref 08 makes mandatory, tested against a provider that really signs.
 *
 *  The database is not touched here: `entitlementOf` is the pure decision "which entitlement does this
 *  event create", and the signature case is real HMAC arithmetic over a body, not a mock. The replay
 *  case is the unique index in the schema; its effect is asserted where the table exists (the gate's
 *  database), and the shape it depends on is asserted here.
 */
import { describe, expect, it } from 'vitest';
import { createSignedTestProvider, sign } from '@/modules/billing/signed-provider';
import { endingOf, entitlementOf } from '@/modules/billing/webhook';

const event = {
  type: 'subscription.activated' as const,
  subscriptionId: 'sub_1',
  userId: 'learner@sample.invalid',
  priceId: 'price_1',
  currentPeriodEnd: '2027-01-15T00:00:00.000Z',
};

describe('a signed webhook', () => {
  it('is parsed when the signature is the one the secret produces', async () => {
    const provider = createSignedTestProvider('s3cret');
    const body = JSON.stringify(event);
    const request = new Request('http://x/api/billing/webhook', {
      method: 'POST',
      headers: { 'x-signature': sign('s3cret', body) },
      body,
    });
    await expect(provider.verifyAndParseWebhook(request)).resolves.toEqual(event);
  });

  it('is refused when the signature is wrong, and when there is none', async () => {
    const provider = createSignedTestProvider('s3cret');
    const body = JSON.stringify(event);
    const cases: Record<string, string>[] = [{ 'x-signature': sign('other-secret', body) }, {}];
    for (const headers of cases) {
      const request = new Request('http://x/api/billing/webhook', { method: 'POST', headers, body });
      await expect(provider.verifyAndParseWebhook(request)).rejects.toThrow(/did not verify/);
    }
  });
});

describe('which entitlement an event creates', () => {
  it('creates a subscription entitlement from an activation, with its period end', () => {
    expect(entitlementOf(event, 'subscription.activated:sub_1')).toEqual({
      userId: 'learner@sample.invalid',
      source: 'subscription',
      sourceId: 'sub_1',
      endsAt: new Date('2027-01-15T00:00:00.000Z'),
    });
  });

  it('creates a purchase entitlement from a payment', () => {
    expect(
      entitlementOf(
        {
          type: 'payment.succeeded',
          paymentId: 'pay_1',
          userId: 'learner@sample.invalid',
          amountMinor: 19900,
          currency: 'EGP',
        },
        'payment.succeeded:pay_1',
      ),
    ).toEqual({ userId: 'learner@sample.invalid', source: 'purchase', sourceId: 'pay_1', endsAt: null });
  });

  it('creates nothing from a cancellation or a failure: ending access is its own delivery', () => {
    expect(
      entitlementOf(
        {
          type: 'subscription.canceled',
          subscriptionId: 'sub_1',
          userId: 'learner@sample.invalid',
          priceId: 'price_1',
        },
        'subscription.canceled:sub_1',
      ),
    ).toBeNull();
  });
});

describe('which entitlement an event ends', () => {
  it('ends the subscription a cancellation, an expiry or a past-due notice names', () => {
    for (const type of ['subscription.canceled', 'subscription.expired', 'subscription.past_due'] as const) {
      expect(
        endingOf({ type, subscriptionId: 'sub_1', userId: 'learner@sample.invalid', priceId: 'price_1' }),
      ).toEqual({
        source: 'subscription',
        sourceId: 'sub_1',
      });
    }
  });

  it('ends the purchase a refund names', () => {
    expect(
      endingOf({
        type: 'payment.refunded',
        paymentId: 'pay_1',
        userId: 'learner@sample.invalid',
        amountMinor: 19900,
        currency: 'EGP',
      }),
    ).toEqual({ source: 'purchase', sourceId: 'pay_1' });
  });

  it('ends nothing for the two events that open access', () => {
    expect(endingOf(event)).toBeNull();
    expect(
      endingOf({
        type: 'payment.succeeded',
        paymentId: 'pay_1',
        userId: 'learner@sample.invalid',
        amountMinor: 100,
        currency: 'EGP',
      }),
    ).toBeNull();
  });
});
