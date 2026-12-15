import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The held state: an admin who has not enrolled a second factor keeps no privileged role, and is told why.
 *
 *  The gate's owner counts as enrolled so it can publish, which would hide this entirely; this spec uses the admin
 *  the seed leaves unenrolled. What it proves is the shape the owner asked for: the sign-in succeeds, the
 *  privileged pages refuse, and the account page says in one sentence what is required and why - not a redirect
 *  that reads like a broken link. */
const ADMIN = 'admin-unenrolled@sample.invalid';

test('an unenrolled admin is held, is told why, and cannot reach the privileged pages', async ({
  browser,
}) => {
  ownedBy('desktop');

  const context = await browser.newContext();
  await signIn(context, ADMIN);
  const page = await context.newPage();

  try {
    // The sentence, on the page a person lands on.
    await page.goto('/ar/account');
    const held = page.getByTestId('second-factor-held');
    await reply.visible(held);
    await expect(held).toContainText('تحقّقًا بخطوتين');
    await expect(held).toContainText('صلاحياتك موقوفة');

    // And the capability itself refuses, by the same rule a learner gets - not by a message on a button.
    const audit = await page.request.get('/ar/admin/audit', { maxRedirects: 0 });
    expect([307, 308, 401, 403, 404]).toContain(audit.status());
    const response = await page.goto('/ar/admin/audit');
    expect(response?.status()).toBe(404);
  } finally {
    await context.close();
  }
});
