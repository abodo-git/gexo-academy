import { expect, ownedBy, test } from './fixtures';

/** Sign in with a magic link and sign out. The link is read from the development
 *  outbox, which stands in for a mail provider until phase 5. */

const EMAIL = 'playwright@sample.invalid';

test('a visitor signs in with a magic link and signs out again', async ({ page, request }) => {
  ownedBy('desktop');
  await page.goto('/ar/login');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  await page.getByLabel('بريدك').fill(EMAIL);
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();

  await expect(page).toHaveURL(/sent=1/);
  await expect(page.getByText('افتح بريدك واضغط الرابط')).toBeVisible();

  const outbox = await request.get('/api/dev/outbox');
  expect(outbox.status()).toBe(200);
  const body = (await outbox.json()) as { messages: { to: string; body: string }[] };
  const mine = body.messages.filter((message) => message.to === EMAIL);
  expect(mine.length).toBeGreaterThan(0);
  const link = mine[mine.length - 1]?.body ?? '';
  expect(link).toContain('/api/auth/magic-link/verify');

  await page.goto(link);
  await expect(page).toHaveURL(/\/ar$/);

  // Land on the site again as a signed-in reader would, rather than trusting
  // whatever the redirect left in the router cache.
  await page.goto('/ar');

  const signOut = page.getByRole('button', { name: 'خروج' }).first();
  await expect(signOut).toBeVisible();

  await page.goto('/ar/login');
  await expect(page.getByText(EMAIL)).toBeVisible();

  await page.getByRole('button', { name: 'خروج' }).first().click();
  await expect(page).toHaveURL(/\/ar$/);
  await expect(page.getByRole('link', { name: 'دخول' })).toBeVisible();
});

test('an invalid email never reaches the server', async ({ page, request }) => {
  ownedBy('desktop');
  await page.goto('/ar/login');
  await page.getByLabel('بريدك').fill('not-an-email');
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();

  // The browser refuses it first: no navigation, and the field reports invalid.
  await expect(page).toHaveURL(/\/ar\/login$/);
  const valid = await page.evaluate(() => {
    const field = document.querySelector('#email');
    return field instanceof HTMLInputElement ? field.validity.valid : true;
  });
  expect(valid).toBe(false);

  // And the server refuses it too, for any client that skips the browser.
  const direct = await request.post('/api/auth/sign-in/magic-link', { data: { email: 'not-an-email' } });
  expect(direct.status()).toBeGreaterThanOrEqual(400);

  const outbox = await request.get('/api/dev/outbox');
  const body = (await outbox.json()) as { messages: { to: string }[] };
  expect(body.messages.some((message) => message.to === 'not-an-email')).toBe(false);
});
