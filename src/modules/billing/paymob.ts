/**
 * Paymob, the first live provider: an Egyptian merchant account paying out in EGP.
 *
 * The evidence for the choice is in decisions.md, and every fact below comes from Paymob's own current docs:
 * the intention API takes the secret key as `Authorization: Token …` and answers with a client secret that
 * launches the hosted checkout (https://developers.paymob.com/paymob-docs/developers/intention-apis/create-intention,
 * last updated 15 Oct 2026); the transaction callback is authenticated by an HMAC-SHA512 over the values of a
 * fixed list of keys, concatenated in the order the docs give
 * (https://developers.paymob.com/paymob-docs/developers/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback,
 * last updated 1 Jun 2026).
 *
 * Two things this file refuses to do, both because they are money:
 * - it never guesses the HMAC field list. The order is a constant here, taken from that page, and a test asserts
 *   it field by field: a wrong order verifies nothing, and a lenient verifier would accept forged callbacks.
 * - it never treats a redirect as payment. Only the callback says a payment succeeded.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { BillingProvider, CheckoutInput, NormalizedEvent } from './provider';

/** The keys of the transaction callback, in the order Paymob concatenates them. */
export const HMAC_KEYS = [
  'amount_cents',
  'created_at',
  'currency',
  'error_occured',
  'has_parent_transaction',
  'obj.id',
  'integration_id',
  'is_3d_secure',
  'is_auth',
  'is_capture',
  'is_refunded',
  'is_standalone_payment',
  'is_voided',
  'order.id',
  'owner',
  'pending',
  'source_data.pan',
  'source_data.sub_type',
  'source_data.type',
  'success',
] as const;

type Transaction = Record<string, unknown>;

function at(transaction: Transaction, path: string): unknown {
  return path.split('.').reduce<unknown>((value, key) => {
    if (value && typeof value === 'object') return (value as Record<string, unknown>)[key];
    return undefined;
  }, transaction);
}

/** The string Paymob signs: the values of `HMAC_KEYS`, in that order, with a missing value contributing
 *  nothing. `false` and `0` are values, so they are kept; `null` and `undefined` are not. */
export function hmacPayload(transaction: Transaction): string {
  return HMAC_KEYS.map((key) => {
    const value = at(transaction, key);
    if (value === null || value === undefined) return '';
    return String(value);
  }).join('');
}

/** The signature of that string, as Paymob computes it: HMAC-SHA512, hex. */
export function paymobSignature(secret: string, transaction: Transaction): string {
  return createHmac('sha512', secret).update(hmacPayload(transaction)).digest('hex');
}

/** Does the callback carry the signature Paymob would have produced? Compared in constant time. */
export function signatureMatches(secret: string, transaction: Transaction, given: string): boolean {
  const expected = paymobSignature(secret, transaction);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Where the customer is sent once the intention exists. The two parameters are the ones the docs name. */
export function unifiedCheckoutUrl(base: string, publicKey: string, clientSecret: string): string {
  const url = new URL('/unifiedcheckout/', base);
  url.searchParams.set('publicKey', publicKey);
  url.searchParams.set('clientSecret', clientSecret);
  return url.toString();
}

/** The callback's `special_reference` is the user id we put on the intention: it is the only link back to a
 *  person, and the callback carries no other. */
export function userIdOf(transaction: Transaction): string | null {
  const order = at(transaction, 'order') as Record<string, unknown> | undefined;
  const reference = order?.merchant_order_id ?? order?.special_reference;
  return typeof reference === 'string' && reference !== '' ? reference : null;
}

/** Paymob's callback, in our own shape. Only a `success` transaction is a payment; anything else is a failure
 *  the entitlement code already knows how to ignore. */
export function normalizeTransaction(transaction: Transaction): NormalizedEvent | null {
  const userId = userIdOf(transaction);
  if (!userId) return null;
  const amount = Number(at(transaction, 'amount_cents'));
  const currency = String(at(transaction, 'currency') ?? '');
  const id = String(at(transaction, 'id') ?? at(transaction, 'obj.id') ?? '');
  if (!id || !Number.isFinite(amount) || currency === '') return null;

  const succeeded = at(transaction, 'success') === true && at(transaction, 'pending') !== true;
  return {
    type: succeeded ? 'payment.succeeded' : 'payment.failed',
    paymentId: id,
    userId,
    amountMinor: Math.round(amount),
    currency,
  };
}

export interface PaymobConfig {
  readonly secretKey: string;
  readonly publicKey: string;
  readonly hmacSecret: string;
  /** The integration ids enabled on the account: cards, wallets, and so on. */
  readonly integrationIds: readonly number[];
  readonly baseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

export function createPaymobProvider(config: PaymobConfig): BillingProvider {
  const base = config.baseUrl ?? 'https://accept.paymob.com';
  const doFetch = config.fetchImpl ?? fetch;

  return {
    id: 'paymob',

    async createCheckout(input: CheckoutInput) {
      const response = await doFetch(`${base}/v1/intention/`, {
        method: 'POST',
        headers: {
          Authorization: `Token ${config.secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amountMinor,
          currency: input.currency,
          payment_methods: config.integrationIds,
          items: [{ name: input.priceId, amount: input.amountMinor, quantity: 1 }],
          // The user id travels as the order reference, which is the only field the callback hands back.
          special_reference: input.userId,
          billing_data: { phone_number: '+201000000000', first_name: 'Gexo', last_name: 'Academy' },
          notification_url: `${new URL(input.successUrl).origin}/api/billing/webhook?provider=paymob`,
          redirection_url: input.successUrl,
        }),
      });
      if (!response.ok) {
        throw new Error(`paymob refused the intention: ${response.status} ${await response.text()}`);
      }
      const body = (await response.json()) as { client_secret?: string };
      if (!body.client_secret) throw new Error('paymob answered without a client secret');
      return { url: unifiedCheckoutUrl(base, config.publicKey, body.client_secret) };
    },

    async cancelSubscription() {
      // A one-time intention has nothing to cancel. Recurring is a separate integration, and the day it is
      // turned on it comes through this same method rather than a second one.
    },

    async refund() {
      throw new Error('paymob refunds are issued from the dashboard until the refund API is wired');
    },

    async verifyAndParseWebhook(request: Request): Promise<NormalizedEvent> {
      const given = new URL(request.url).searchParams.get('hmac') ?? '';
      const transaction = (await request.json()) as Transaction;
      // The processed callback wraps the transaction in `obj`; the response callback does not.
      const payload = (transaction.obj as Transaction | undefined) ?? transaction;
      if (!given || !signatureMatches(config.hmacSecret, transaction, given)) {
        throw new Error('paymob signature did not verify');
      }
      const event = normalizeTransaction({ ...payload, order: payload.order ?? transaction.order });
      if (!event) throw new Error('paymob callback carried no order reference');
      return event;
    },
  };
}
