import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

const LEARNER = 'learner@sample.invalid';

/** The subscription page, read the way a visitor reads it.
 *
 *  Ref 08: the plans and the amounts come from the database, the yearly saving is computed, the policy
 *  and the payment methods are visible, and choosing a plan goes to the provider's hosted page. Nothing
 *  is charged and nothing is written here: the fake provider's page is where the button lands.
 */

test('the subscription page shows the stored plans and their computed saving', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  // Signed in: the checkout route sends an anonymous visitor to the login page, because a checkout
  // belongs to a person. The plan page itself is readable by anyone.
  const context = await browser.newContext();
  await signIn(context, LEARNER);
  const page = await context.newPage();

  const response = await page.goto('/ar/subscribe');
  expect(response?.status()).toBe(200);

  const plan = page.getByTestId('plan').filter({ hasText: 'الأكاديمية كاملة' });
  await reply.visible(plan);
  // The two prices the seed writes, printed from the minor units.
  await expect(plan.getByText('199.00 EGP')).toBeVisible();
  await expect(plan.getByText('1990.00 EGP')).toBeVisible();
  // 19900 x 12 against 199000 is 17%, computed and not written by hand.
  await expect(plan.getByText(/17%/)).toBeVisible();

  // The policy and the payment methods are on the page, not behind a link.
  await expect(
    page.getByText('الاسترجاع خلال ١٤ يومًا من أول دفعة، ما لم تكن قد أكملت أكثر من مسار واحد.'),
  ).toBeVisible();
  await expect(
    page.getByText('البطاقات والمحافظ المحلية عبر مزوّد الدفع. لا نحفظ بيانات بطاقتك.'),
  ).toBeVisible();

  // Choosing the monthly plan lands on the provider's pending page - nothing is charged.
  await plan.getByRole('button', { name: 'اختر هذه الخطة' }).first().click();
  await page.waitForURL(/\/ar\/subscribe\/pending/);
  await reply.visible(page.getByTestId('pending-state'));
  await context.close();
});
