import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The audit log, measured on the page.
 *
 *  `references/07` asks for a row for every administrative change - who, when, what - readable by
 *  `admin` and `owner`. This spec proves the row appears where a person can read it after a real
 *  publish, and that a learner cannot open the log at all. The publish is undone at the end: a
 *  check that writes has to delete what it created.
 */

const OWNER = 'owner@sample.invalid';
const LEARNER = 'audit-fixture@sample.invalid';
/** Its own lesson, published and unpublished inside this spec. */
const _FIXTURE = 'zz-revision-fixture';
const TITLE = 'درس العيّنة للمراجعات';

test('a publish is recorded where an owner reads it, and a learner cannot open the log', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();
  expect((await learnerPage.goto('/ar/admin/audit'))?.status()).toBe(404);
  await learner.close();

  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const page = await owner.newPage();
  expect((await page.goto('/ar/admin/audit'))?.status()).toBe(200);
  const before = await page.getByTestId('audit-row').count();

  let published = false;
  try {
    await page.goto('/ar/editor');
    const row = page.getByTestId('editor-row').filter({ hasText: TITLE });
    await row.getByRole('button', { name: 'انشر' }).click();
    await page.waitForURL(/done=publish/);
    published = true;

    await page.goto('/ar/admin/audit');
    const after = await page.getByTestId('audit-row').count();
    expect(after).toBeGreaterThan(before);
    const newest = page.getByTestId('audit-row').first();
    await expect(newest).toHaveAttribute('data-action', 'lesson.publish');
    await expect(newest).toContainText(OWNER);
  } finally {
    if (published) {
      await page.goto('/ar/editor');
      const back = page.getByTestId('editor-row').filter({ hasText: TITLE });
      if ((await back.getByRole('button', { name: 'أوقف النشر' }).count()) > 0) {
        await back.getByRole('button', { name: 'أوقف النشر' }).click();
        await page.waitForURL(/done=unpublish/);
      }
    }
    await owner.close();
  }
});
