/**
 * A provider that signs its webhooks with a shared secret, for the tests that need a real refusal.
 *
 * Not a product feature: it exists so "the signature did not verify" is exercised against actual HMAC
 * arithmetic instead of a mock that returns a rejection. It is registered as `signed-test` and never
 * selected by configuration.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { BillingProvider, CheckoutInput, NormalizedEvent } from './provider';

export function sign(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex');
}

export function createSignedTestProvider(secret: string): BillingProvider & { readonly signed: string } {
  return {
    id: 'signed-test',
    signed: secret,
    async createCheckout(input: CheckoutInput) {
      return { url: `/ar/subscribe/pending?signed=${encodeURIComponent(input.priceId)}` };
    },
    async cancelSubscription() {},
    async refund() {},
    async verifyAndParseWebhook(request: Request): Promise<NormalizedEvent> {
      const body = await request.text();
      const header = request.headers.get('x-signature') ?? '';
      const expected = sign(secret, body);
      const given = Buffer.from(header, 'utf8');
      const want = Buffer.from(expected, 'utf8');
      if (given.length !== want.length || !timingSafeEqual(given, want)) {
        throw new Error('signature did not verify');
      }
      return JSON.parse(body) as NormalizedEvent;
    },
  };
}
