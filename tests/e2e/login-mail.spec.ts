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
