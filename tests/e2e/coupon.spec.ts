import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** A coupon is checked on the server before the provider is told about it.
 *
 *  Ref 08: coupons are created in the admin, synced with the provider, and their use is always
 *  verified on the server. The seeded `LAUNCH` coupon (20%) is the one that works; a code nobody
 *  issued must be refused here, not handed to a provider that might honour it.
 *
 *  Two form posts, no page loads: the checkout route answers with a redirect, and its location is the
 *  whole fact - `pending` means the provider was asked, `refused=coupon-invalid` means it was not.
 */
const LEARNER = 'learner@sample.invalid';

async function checkout(page: import('@playwright/test').Page, priceId: string, couponCode?: string) {
  const response = await page.request.post('/api/billing/checkout', {
    form: { priceId, locale: 'ar', ...(couponCode ? { couponCode } : {}) },
    maxRedirects: 0,
  });
  return { status: response.status(), location: response.headers().location ?? '' };
}

test('a coupon is checked on the server, and an unknown one never reaches the provider', async ({
  browser,
}) => {
  ownedBy('desktop');

  const context = await browser.newContext();
  await signIn(context, LEARNER);
  const page = await context.newPage();

  try {
    // The price id comes from the page the learner reads, not from a constant: the seed's ids are
    // uuids, and a spec that invented one would be testing its own fixture.
    await page.goto('/ar/subscribe');
    const priceId = await page.locator('input[name="priceId"]').first().inputValue();
    expect(priceId.length).toBeGreaterThan(10);
    // The seeded price and the seeded coupon: the provider is asked, and the checkout is real.
    const accepted = await checkout(page, priceId, 'LAUNCH');
    expect(accepted.status).toBeLessThan(400);
    expect(accepted.location).toContain('/subscribe/pending');

    // A code nobody issued is refused by our server, so the provider is never told about it.
    const refused = await checkout(page, priceId, 'NOT-A-COUPON');
    expect(refused.location).toContain('refused=coupon-invalid');
    expect(refused.location).not.toContain('/subscribe/pending');

    // And the same price with no coupon still checks out: the coupon path did not break the plain one.
    const plain = await checkout(page, priceId);
    expect(plain.location).toContain('/subscribe/pending');
  } finally {
    await context.close();
  }
});
