import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Pricing is the owner's screen (ref 08 puts it in the dashboard, `price:manage` in ref 07).
 *
 *  What this asserts is what a person sees: the product the seed writes, its two prices printed from
 *  the stored minor-unit integers, and a learner who cannot open the page at all. Nothing is written.
 */

const OWNER = 'owner@sample.invalid';
const LEARNER = 'learner@sample.invalid';

test('the owner reads the prices the database holds, and a learner gets 404', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();
  expect((await learnerPage.goto('/ar/admin/pricing'))?.status()).toBe(404);
  await learner.close();

  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const page = await owner.newPage();
  try {
    expect((await page.goto('/ar/admin/pricing'))?.status()).toBe(200);
    const product = page.getByTestId('pricing-product').filter({ hasText: 'الأكاديمية كاملة' });
    await reply.visible(product);
    // 19900 and 199000 minor units print as money, not as integers.
    await expect(product.getByTestId('pricing-price').filter({ hasText: '199.00 EGP' })).toBeVisible();
    await expect(product.getByTestId('pricing-price').filter({ hasText: '1990.00 EGP' })).toBeVisible();
    await expect(page.getByTestId('pricing-coupon').filter({ hasText: 'LAUNCH' })).toBeVisible();
  } finally {
    await owner.close();
  }
});
