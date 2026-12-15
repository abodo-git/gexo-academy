/** The provider boundary: an unknown id is a named error, a refused price never reaches the provider,
 *  and a checkout the provider does receive carries the exact price and currency it was asked for. */
import { describe, expect, it } from 'vitest';
import { checkoutRefusal } from '@/modules/billing/checkout';
import {
  createFakeProvider,
  providerFor,
  registerProvider,
  UnknownProviderError,
} from '@/modules/billing/provider';

describe('the provider registry', () => {
  it('refuses an id nobody registered, by name', () => {
    expect(() => providerFor('stripe')).toThrow(UnknownProviderError);
    expect(() => providerFor('stripe')).toThrow(/no billing provider registered as "stripe"/);
  });

  it('answers with the provider that was registered', () => {
    const fake = createFakeProvider({ url: '/ar/subscribe/pending?fake=ok' });
    registerProvider(fake);
    expect(providerFor('fake').id).toBe('fake');
  });
});

describe('what a checkout refuses before it reaches a provider', () => {
  it('refuses an inactive price', () => {
    expect(checkoutRefusal({ priceActive: false, productActive: true })).toBe('price-inactive');
  });

  it('refuses a price whose product is inactive', () => {
    expect(checkoutRefusal({ priceActive: true, productActive: false })).toBe('product-inactive');
  });

  it('allows the one case that should reach the provider', () => {
    expect(checkoutRefusal({ priceActive: true, productActive: true })).toBeNull();
  });
});

describe('the fake provider', () => {
  it('records exactly what it was asked for, and returns a hosted url', async () => {
    const fake = createFakeProvider({ url: '/ar/subscribe/pending?fake=price-1' });
    const result = await fake.createCheckout({
      userId: 'user-1',
      priceId: 'price-1',
      couponCode: 'LAUNCH',
      amountMinor: 49_900,
      currency: 'EGP',
      successUrl: '/ar/subscribe/done',
      cancelUrl: '/ar/subscribe',
    });
    expect(result.url).toBe('/ar/subscribe/pending?fake=price-1');
    expect(fake.recorded).toEqual([
      {
        provider: 'fake',
        userId: 'user-1',
        priceId: 'price-1',
        couponCode: 'LAUNCH',
        amountMinor: 49_900,
        currency: 'EGP',
        successUrl: '/ar/subscribe/done',
        cancelUrl: '/ar/subscribe',
      },
    ]);
  });

  it('refuses to pretend it can verify a webhook signature', async () => {
    const fake = createFakeProvider();
    await expect(fake.verifyAndParseWebhook(new Request('http://x/webhook'))).rejects.toThrow(
      /does not sign webhooks/,
    );
  });
});
