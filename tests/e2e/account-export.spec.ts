import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** My data, out: the file is the person's own rows and nobody else's.
 *
 *  Two people are signed in on purpose. The export must carry the first person's progress and none of the
 *  second's, which is the whole security of the feature - there is no id in the url to tamper with, so the test
 *  tampers with the only thing left: who is asking. */
const FIRST = 'learner@sample.invalid';
const SECOND = 'audit-fixture@sample.invalid';

test("a person downloads their own data, and not another person's", async ({ browser, page }) => {
  ownedBy('desktop');

  // Signed out, there is nothing to export.
  expect((await page.request.get('/api/account/export')).status()).toBe(401);

  const mine = await browser.newContext();
  const theirs = await browser.newContext();
  await signIn(mine, FIRST);
  await signIn(theirs, SECOND);
  const minePage = await mine.newPage();
  const theirsPage = await theirs.newPage();

  try {
    // The first person does a lesson, so the file has something in it that belongs to them.
    await minePage.goto('/ar/lessons/zz-qa-fixture');
    const tick = minePage.getByRole('button', { name: 'أنجزت هذه الخطوة' });
    if (await tick.count()) await tick.first().click();

    // The link on the account page is the way in, and it answers with a file.
    await minePage.goto('/ar/account');
    const link = minePage.getByTestId('export-link');
    await reply.visible(link);
    const response = await minePage.request.get('/api/account/export');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-disposition']).toContain('gexo-academy-');
    const file = await response.json();

    expect(file.format).toBe('gexo-academy-export');
    expect(file.person.email).toBe(FIRST);
    expect(file.progress.length).toBeGreaterThan(0);
    for (const key of ['proofs', 'certificates', 'reviews']) expect(Array.isArray(file[key])).toBe(true);

    // The other person's file is their own: the first person's email never appears in it.
    const other = await theirsPage.request.get('/api/account/export');
    expect(other.status()).toBe(200);
    const otherFile = await other.json();
    expect(otherFile.person.email).toBe(SECOND);
    expect(JSON.stringify(otherFile)).not.toContain(FIRST);
  } finally {
    await mine.close();
    await theirs.close();
  }
});
