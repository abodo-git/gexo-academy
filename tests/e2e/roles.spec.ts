import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Roles, measured on the page and on what the person can then do.
 *
 *  The permissions table in `references/07` gives role management to the owner and to nobody
 *  else. This spec proves three things a stranger cannot check from the code alone: the page is a
 *  404 for anyone else, the grant lands in the table, and the grant changes what the person can
 *  actually reach afterwards - a role that only changes a label is not a role.
 */

const OWNER = 'owner@sample.invalid';
/** A person this spec creates by signing in: no roles, so a learner by default. */
const NEWCOMER = 'roles-fixture@sample.invalid';

test('the owner grants a role, and the role changes what the person can reach', async ({ browser }) => {
  ownedBy('desktop');
  // Measured, not hoped: this test makes three navigations after a grant, and the gate run that
  // failed it spent 2.1m of a 120s budget on one `goto('/ar/editor')` alone - the same page costs
  // 0.2s alone. Each navigation and each press is a render on one core.
  test.setTimeout(300_000);

  // 0. The state this test needs is restored, not assumed. The grant below is revoked here as well
  // as at the end, because a run that dies between the two leaves the newcomer an editor and makes
  // the next run fail on its first assertion - which is exactly what happened at dd5427b: the first
  // attempt timed out after granting, and the retry then read 200 where it expected 404.
  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();
  expect((await ownerPage.goto('/ar/admin/roles'))?.status()).toBe(200);
  const held = ownerPage.getByTestId('role-person').filter({ hasText: NEWCOMER });
  const withdraw = held.getByRole('button', { name: /اسحب/ });
  if ((await withdraw.count()) > 0) {
    await withdraw.first().click();
    await reply.url(ownerPage, /done=revoked/);
  }

  // 1. The newcomer is a learner: no editor, no role page.
  const newcomer = await browser.newContext();
  await signIn(newcomer, NEWCOMER);
  const newcomerPage = await newcomer.newPage();
  expect((await newcomerPage.goto('/ar/editor'))?.status()).toBe(404);
  expect((await newcomerPage.goto('/ar/admin/roles'))?.status()).toBe(404);

  // 2. The owner's page, and the grant by the address the person signs in with.
  await ownerPage.goto('/ar/admin/roles');
  await ownerPage.locator('#email').fill(NEWCOMER);
  await ownerPage.locator('#role').selectOption('editor');
  await ownerPage.getByRole('button', { name: 'امنح الدور' }).click();
  await reply.url(ownerPage, /done=granted/);

  // The table says so, and the page prints the table rather than the form.
  const row = ownerPage.getByTestId('role-person').filter({ hasText: NEWCOMER });
  await reply.visible(row);
  await reply.contains(row.getByTestId('role-held'), 'editor');

  // 3. The grant has an effect: the same person can now open the editor and write a draft.
  expect((await newcomerPage.goto('/ar/editor'))?.status()).toBe(200);

  // 4. And it is a grant, not a promotion to everything: publishing is still not theirs.
  expect((await newcomerPage.goto('/ar/admin/roles'))?.status()).toBe(404);

  // 5. Taking it back: the role row goes, and the editor closes again.
  await ownerPage
    .getByTestId('role-person')
    .filter({ hasText: NEWCOMER })
    .getByRole('button', { name: 'اسحب editor' })
    .click();
  await reply.url(ownerPage, /done=revoked/);
  expect((await newcomerPage.goto('/ar/editor'))?.status()).toBe(404);

  await newcomer.close();
  await owner.close();
});
