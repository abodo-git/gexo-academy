import { createHmac } from 'node:crypto';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The learner's account page shows what they paid, and nothing else's.
 *
 *  Ref 08: an invoice here is the payment row plus the provider's own receipt, so the page must show the
 *  amount the webhook reported and the state it is now in. The page is scoped by the session's address, so
 *  a second learner sees an empty list while the first sees their payment. Both learners are fixture
 *  addresses and the gate's database is destroyed per run, so the rows this writes cannot reach another run;
 *  there is no UI that deletes a payment, which is right - a payment record is not the learner's to erase.
 */

const LEARNER = 'account-learner@sample.invalid';
const OTHER = 'account-other@sample.invalid';
// Set by playwright.config.ts, one value per run: the server and the spec cannot disagree.
const SECRET = process.env.BILLING_TEST_SECRET ?? '';

async function deliver(page: import('@playwright/test').Page, payload: Record<string, unknown>) {
  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', SECRET).update(body).digest('hex');
  const response = await page.request.post('/api/billing/webhook', {
    headers: { 'x-signature': signature, 'content-type': 'application/json' },
    data: body,
  });
  expect(response.status()).toBe(200);
}

test('a paid learner sees their payment on their account page, and another learner does not', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();
  const other = await browser.newContext();
  await signIn(other, OTHER);
  const otherPage = await other.newPage();

  try {
    // Nothing paid yet: the page is real and says so, rather than looking broken.
    await learnerPage.goto('/ar/account');
    await reply.visible(learnerPage.getByTestId('account-access'));
    await expect(learnerPage.getByTestId('payment-row')).toHaveCount(0);

    await deliver(learnerPage, {
      type: 'payment.succeeded',
      paymentId: 'pay_gate_account_1',
      userId: LEARNER,
      amountMinor: 4900,
      currency: 'EGP',
      priceId: 'price_gate_1',
    });

    // The amount and the state the webhook reported, on the learner's own page.
    await learnerPage.goto('/ar/account');
    const row = learnerPage.getByTestId('payment-row');
    await reply.visible(row);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('49');
    await expect(row).toContainText('مدفوعة');

    // A refund is part of the record, not an erasure: the same row, now refunded.
    await deliver(learnerPage, {
      type: 'payment.refunded',
      paymentId: 'pay_gate_account_1',
      userId: LEARNER,
      amountMinor: 4900,
      currency: 'EGP',
      priceId: 'price_gate_1',
    });
    await learnerPage.goto('/ar/account');
    await reply.visible(row);
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('مستردّة');

    // Another learner's page is empty: the list follows the session, not the URL.
    await otherPage.goto('/ar/account');
    await reply.visible(otherPage.getByTestId('account-access'));
    await expect(otherPage.getByTestId('payment-row')).toHaveCount(0);
  } finally {
    await learner.close();
    await other.close();
  }
});
