/** Paymob's callback signature and its checkout link, as the docs define them.
 *
 *  The field order is the whole security of the callback: a verifier that concatenates the right values in the
 *  wrong order verifies nothing, and one that is lenient accepts forged payments. So the order is asserted field
 *  by field here rather than trusted to a comment. */
import { describe, expect, it } from 'vitest';
import {
  HMAC_KEYS,
  hmacPayload,
  normalizeTransaction,
  paymobSignature,
  signatureMatches,
  unifiedCheckoutUrl,
} from '@/modules/billing/paymob';

const transaction = {
  amount_cents: 49_900,
  created_at: '2026-12-15T10:00:00Z',
  currency: 'EGP',
  error_occured: false,
  has_parent_transaction: false,
  integration_id: 5_409_127,
  is_3d_secure: true,
  is_auth: false,
  is_capture: false,
  is_refunded: false,
  is_standalone_payment: true,
  is_voided: false,
  owner: 42,
  pending: false,
  success: true,
  id: 900_001,
  obj: { id: 900_001 },
  order: { id: 123_456, merchant_order_id: 'user-1' },
  source_data: { pan: '2346', sub_type: 'MasterCard', type: 'card' },
};

describe("Paymob's hmac string", () => {
  it('lists the keys in the order the docs give', () => {
    expect(HMAC_KEYS).toEqual([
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
    ]);
  });

  it('concatenates those values, nested ones included, with nothing between them', () => {
    expect(hmacPayload(transaction)).toBe(
      '499002026-12-15T10:00:00ZEGPfalsefalse9000015409127truefalsefalsefalsetruefalse12345642false2346MasterCardcardtrue',
    );
  });

  it('keeps false and zero, and leaves out a value that is not there', () => {
    expect(hmacPayload({ success: false, amount_cents: 0 })).toBe('0false');
  });
});

describe('the signature', () => {
  it('is sha512 over that string, and only the matching one verifies', () => {
    const good = paymobSignature('hmac-secret', transaction);
    expect(good).toHaveLength(128);
    expect(signatureMatches('hmac-secret', transaction, good)).toBe(true);
    expect(signatureMatches('hmac-secret', transaction, good.toUpperCase())).toBe(true);
    expect(signatureMatches('other-secret', transaction, good)).toBe(false);
    expect(signatureMatches('hmac-secret', { ...transaction, amount_cents: 100 }, good)).toBe(false);
  });
});

describe('the checkout link', () => {
  it('carries the public key and the client secret the intention answered with', () => {
    const url = unifiedCheckoutUrl('https://accept.paymob.com', 'pk_test_1', 'cs_abc');
    expect(url).toBe('https://accept.paymob.com/unifiedcheckout/?publicKey=pk_test_1&clientSecret=cs_abc');
  });
});

describe('a callback in our own shape', () => {
  it('is a payment when it succeeded, with the amount and the order reference', () => {
    expect(normalizeTransaction(transaction)).toEqual({
      type: 'payment.succeeded',
      paymentId: '900001',
      userId: 'user-1',
      amountMinor: 49_900,
      currency: 'EGP',
    });
  });

  it('is a failure when it did not, and nothing at all without an order reference', () => {
    expect(normalizeTransaction({ ...transaction, success: false })?.type).toBe('payment.failed');
    expect(normalizeTransaction({ ...transaction, order: { id: 1 } })).toBeNull();
  });
});
