import { expect, ownedBy, test } from './fixtures';

/** The sign-in page in the gate: a deployment that can send mail offers the form.
 *
 *  The other half - a deployment that cannot send mail showing the sentence instead of the form - cannot be proved
 *  from inside this gate, because the gate is one server and it has an outbox. It is proved by reading a production
 *  start with no `MAIL_PROVIDER`: `curl /ar/login` contains the pause sentence and no email field. The decision itself
 *  is `signInMailReady`, unit-tested in `tests/unit/mail.test.ts`.
 */
test('the sign-in page offers the form on a deployment that can send mail', async ({ page }) => {
  ownedBy('desktop');

  const opened = await page.goto('/ar/login');
  expect(opened?.status()).toBe(200);
  await expect(page.getByLabel('بريدك')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أرسل رابط الدخول' })).toBeVisible();
  // The pause sentence is for a deployment that cannot send, and this one can.
  await expect(page.getByText('الدخول متوقف مؤقتًا', { exact: false })).toHaveCount(0);
});

/** When the provider's allowance is gone, the screen has to say something a person can act on.
 *
 *  Resend answers 429 with `daily_quota_exceeded` or `monthly_quota_exceeded` and does not queue or retry the
 *  message, so "try again" is a false instruction: nothing will arrive today however often they ask. The page says
 *  which window is closed and that the address is fine.
 *
 *  Two halves, proved in two places: `sendMail` turning a 429 into the right window, and the action turning that
 *  window into `?error=quota-day` or `?error=quota-month`, are unit-tested in `tests/unit/mail.test.ts`. This test
 *  proves the sentence those values render, in both languages, on the real page.
 */
test('the sign-in page tells a person the allowance is gone, and when it returns', async ({ page }) => {
  ownedBy('desktop');

  const daily = await page.goto('/ar/login?error=quota-day');
  expect(daily?.status()).toBe(200);
  await expect(page.getByText('حصة البريد اليومية انتهت', { exact: false })).toBeVisible();
  await expect(page.getByText('بعد منتصف الليل بتوقيت UTC', { exact: false })).toBeVisible();
  // The address is not the problem, and the form stays: they can come back when the window opens.
  await expect(page.getByText('لا شيء خطأ في بريدك', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'أرسل رابط الدخول' })).toBeVisible();

  const monthly = await page.goto('/en/login?error=quota-month');
  expect(monthly?.status()).toBe(200);
  await expect(page.getByText('The monthly email allowance is used up', { exact: false })).toBeVisible();
  await expect(page.getByText('start of next month', { exact: false })).toBeVisible();

  // A plain rate limit is a moment, not a day, and says so.
  const brief = await page.goto('/en/login?error=quota-short');
  expect(brief?.status()).toBe(200);
  await expect(page.getByText('Wait a moment and try again', { exact: false })).toBeVisible();
});
