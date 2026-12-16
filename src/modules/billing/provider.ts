/**
 * The provider boundary: one interface, and the product never learns which provider is behind it.
 *
 * Ref 08 is explicit that the product must not be tied to a provider, and that the first real one
 * depends on where a merchant account can be opened - a decision, not a build step. So this file ships
 * the interface, the normalized event, and a `fake` provider the tests drive. The first live provider
 * is added behind the same interface once that decision is made, and nothing above this line changes.
 *
 * Two rules that the interface makes possible and the rest of the code depends on:
 * - no card data ever reaches us: `createCheckout` returns a hosted URL and nothing else;
 * - a webhook is verified and parsed by the provider, and reaches us already normalized, so the
 *   entitlement code has one shape to handle instead of one per provider.
 */

export interface CheckoutInput {
  readonly userId: string;
  readonly priceId: string;
  readonly couponCode?: string;
  /** What to charge, already discounted and already checked: a provider is never asked to work out a price. */
  readonly amountMinor: number;
  readonly currency: string;
  readonly successUrl: string;
  readonly cancelUrl: string;
}

export type NormalizedEvent =
  | {
      readonly type:
        | 'subscription.activated'
        | 'subscription.renewed'
        | 'subscription.canceled'
        | 'subscription.past_due'
        | 'subscription.expired';
      readonly subscriptionId: string;
      readonly userId: string;
      readonly priceId: string;
      readonly currentPeriodEnd?: string;
    }
  | {
      readonly type: 'payment.succeeded' | 'payment.refunded' | 'payment.failed';
      readonly paymentId: string;
      readonly userId: string;
      readonly amountMinor: number;
      readonly currency: string;
    };

export interface BillingProvider {
  readonly id: string;
  createCheckout(input: CheckoutInput): Promise<{ readonly url: string }>;
  /** Managing a subscription at the provider, when the provider offers it. */
  createPortalSession?(userId: string, returnUrl: string): Promise<{ readonly url: string }>;
  cancelSubscription(subscriptionId: string, atPeriodEnd: boolean): Promise<void>;
  refund(paymentId: string, amountMinor?: number): Promise<void>;
  /** Verify the signature and answer in our own shape; a provider that cannot verify must throw. */
  verifyAndParseWebhook(request: Request): Promise<NormalizedEvent>;
}

/** A provider that is not configured, named so a misconfiguration is a message and not a crash. */
export class UnknownProviderError extends Error {
  constructor(id: string) {
    super(`no billing provider registered as "${id}"`);
    this.name = 'UnknownProviderError';
  }
}

/** What a fake provider recorded, so a test can assert the exact price and currency it was asked for. */
export interface RecordedCheckout extends CheckoutInput {
  readonly provider: string;
}

export function createFakeProvider(options: { readonly url?: string } = {}): BillingProvider & {
  readonly recorded: RecordedCheckout[];
} {
  const recorded: RecordedCheckout[] = [];
  return {
    id: 'fake',
    recorded,
    async createCheckout(input) {
      recorded.push({ ...input, provider: 'fake' });
      return { url: options.url ?? `/ar/subscribe/pending?fake=${encodeURIComponent(input.priceId)}` };
    },
    async cancelSubscription() {
      // Nothing to cancel at a provider that does not exist; the record is the point.
    },
    async refund() {
      // Same: the fake refunds nothing, and the code path is what a real provider will exercise.
    },
    async verifyAndParseWebhook() {
      throw new Error('the fake provider does not sign webhooks: a real one must');
    },
  };
}

/** The fake records a purchase and charges nothing, so loading it in production would let a checkout report success
 *  with no money behind it - the same lie as a magic link written to a file. It is registered only where it belongs:
 *  development, test, and the gate (which runs `next start`, so `NODE_ENV` is production there, and says so with
 *  `ALLOW_FAKE_BILLING=1` - the same shape as `GATE_RATE_LIMIT_OFF`). */
export function fakeBillingAllowed(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== 'production' || env.ALLOW_FAKE_BILLING === '1';
}

const registry = new Map<string, BillingProvider>(
  fakeBillingAllowed() ? [[createFakeProvider().id, createFakeProvider()]] : [],
);

/** Register a provider under its id. Called once per provider at start-up. */
export function registerProvider(provider: BillingProvider): void {
  registry.set(provider.id, provider);
}

/** The provider a request must go through. An unknown id is a named error, never a silent default. */
export function providerFor(id: string): BillingProvider {
  const provider = registry.get(id);
  if (!provider) throw new UnknownProviderError(id);
  return provider;
}

/** The providers this deployment can actually use.
 *
 *  The fake is always there (nothing is charged). The signed test provider is registered only when
 *  `BILLING_TEST_SECRET` is set - it exists so the gate can post a real signed webhook and prove the
 *  replay rule against the table, and it is not selectable in production because the secret is not set
 *  there.
 */
export async function registerConfiguredProviders(): Promise<void> {
  const secret = process.env.BILLING_TEST_SECRET;
  if (secret) {
    const { createSignedTestProvider } = await import('./signed-provider');
    registerProvider(createSignedTestProvider(secret));
  }

  // The live provider exists only when its keys do. Without them there is no Paymob to select, and a checkout
  // asked for it is a named error rather than a charge against a half-configured account.
  const paymobSecret = process.env.PAYMOB_SECRET_KEY;
  const paymobPublic = process.env.PAYMOB_PUBLIC_KEY;
  const paymobHmac = process.env.PAYMOB_HMAC_SECRET;
  const integrations = (process.env.PAYMOB_INTEGRATION_IDS ?? '')
    .split(',')
    .map((id) => Number(id.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  if (paymobSecret && paymobPublic && paymobHmac && integrations.length > 0) {
    const { createPaymobProvider } = await import('./paymob');
    registerProvider(
      createPaymobProvider({
        secretKey: paymobSecret,
        publicKey: paymobPublic,
        hmacSecret: paymobHmac,
        integrationIds: integrations,
      }),
    );
  }
}
