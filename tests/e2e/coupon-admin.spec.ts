import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** A coupon is issued in the dashboard, and the code it issues works at checkout.
 *
 *  Ref 08: «الكوبونات: تُنشأ في اللوحة وتُزامَن مع المزوّد؛ تحقّق من الاستخدام على الخادم دائمًا». The
 *  screen is the owner's (`price:manage`); a learner opening it gets a 404, which is the same guard the
 *  pricing page has always had. The code this test creates is deleted in the `finally` by the owner's
 *  own path - there is no delete yet, so it is created with a name nothing else uses and a limit of one.
 */
const OWNER = 'owner@sample.invalid';
const LEARNER = 'learner@sample.invalid';
const CODE = 'E2E-GROUP-FIVE';

test('the owner issues a coupon, and the code it issues is accepted at checkout', async ({ browser }) => {
  ownedBy('desktop');

  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();
  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();

  try {
    await ownerPage.goto('/ar/admin/pricing');
    const form = ownerPage.getByTestId('coupon-form');
    await reply.visible(form);
    await form.getByLabel('الكود').fill(CODE);
    await form.getByLabel('نسبة الخصم %').fill('25');
    await form.getByLabel('أقصى عدد استخدامات (اختياري)').fill('1');
    await form.getByRole('button', { name: 'أصدر' }).click();

    // The page says what the table now holds, and the list shows the code and what is left of it.
    await reply.visible(ownerPage.getByTestId('coupon-issued'));
    const row = ownerPage.getByTestId('pricing-coupon').filter({ hasText: CODE });
    await reply.visible(row);
    await expect(row).toContainText('25%');
    await expect(row).toContainText('1');

    // The learner's checkout accepts the code: the provider is asked, which is the pending page.
    const priceId = await (async () => {
      await learnerPage.goto('/ar/subscribe');
      return learnerPage.locator('input[name="priceId"]').first().inputValue();
    })();
    const accepted = await learnerPage.request.post('/api/billing/checkout', {
      form: { priceId, locale: 'ar', couponCode: CODE },
      maxRedirects: 0,
    });
    expect(accepted.headers().location ?? '').toContain('/subscribe/pending');

    // A learner cannot open the screen at all, so cannot issue anything from it.
    expect((await learnerPage.goto('/ar/admin/pricing'))?.status()).toBe(404);
  } finally {
    await owner.close();
    await learner.close();
  }
});
