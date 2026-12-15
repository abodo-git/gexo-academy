import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Deleting an account: a deliberate act, refused when the confirmation is wrong, and final when it is right.
 *
 *  The person here exists only for this spec, because it ends by removing the account it used. */
// A person of its own, not one another spec signs in as: this spec ends by deleting the account, and a deleted
// seeded editor would make every later spec that uses them fail for a reason that has nothing to do with it.
const LEAVER = 'leaver@sample.invalid';

test('a wrong confirmation deletes nothing, and the right one deletes the account', async ({ browser }) => {
  ownedBy('desktop');

  const context = await browser.newContext();
  await signIn(context, LEAVER);
  const page = await context.newPage();

  try {
    await page.goto('/ar/account');
    const confirm = page.getByTestId('delete-confirm');
    await reply.visible(confirm);

    // A near miss is refused, and the account is still there.
    await confirm.fill('someone-else@sample.invalid');
    await page.getByTestId('delete-submit').click();
    await reply.url(page, /refused=confirmation-mismatch/);
    await expect(page.getByTestId('delete-refused')).toBeVisible();
    expect((await context.request.get('/api/auth/get-session')).ok()).toBe(true);

    // The right one deletes it, and the session it was signed in with is gone with it.
    await page.getByTestId('delete-confirm').fill(LEAVER);
    await page.getByTestId('delete-submit').click();
    await reply.url(page, /deleted=1/);
    const session = await context.request.get('/api/auth/get-session');
    const body = (await session.json()) as { session?: unknown } | null;
    expect(body?.session ?? null).toBeNull();

    // And the account page is no longer theirs: it sends a signed-out visitor to the login page.
    await page.goto('/ar/account');
    await expect(page).toHaveURL(/\/ar\/login/);
  } finally {
    await context.close();
  }
});
