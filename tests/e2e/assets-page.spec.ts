import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The asset page: what is stored, what a lesson names and nothing is stored for, and the delete.
 *
 *  The delete's refusal is the feature - an image a lesson points at cannot go, and the page names the
 *  lesson that has to be edited first. The spec's own write is a throwaway key it uploads and deletes,
 *  so it leaves nothing behind; the refusal is proved against the fixture lesson's own image.
 */

const OWNER = 'owner@sample.invalid';
const THROWAWAY = 'fixture-delete-me';
const NAMED = 'fixture-cover';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);

test('the asset page lists what is stored, refuses to delete what a lesson names, and deletes its own key', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    // Two uploads: the throwaway key this spec deletes, and the fixture lesson's own image, so the
    // refusal below is proved against a key that is stored *and* named. The second is the same key
    // `assets.spec` uploads, and the same key uploaded again replaces, so neither spec depends on
    // which ran first.
    for (const key of [THROWAWAY, NAMED]) {
      await page.goto('/ar/editor/assets');
      await page.getByLabel('المفتاح').fill(key);
      await page.setInputFiles('#file', { name: `${key}.png`, mimeType: 'image/png', buffer: PNG });
      await page.getByRole('button', { name: 'ارفع الصورة' }).click();
      await reply.url(page, /done=stored/);
    }

    // It is in the list, with a thumbnail that resolves.
    const row = page.getByTestId('asset-row').filter({ hasText: THROWAWAY });
    await reply.visible(row);
    const thumb = row.locator(`img[src^="/api/assets/${THROWAWAY}"]`);
    await expect(thumb).toBeVisible();

    // The fixture lesson's image is named by a lesson version, so it cannot be deleted: the page says
    // which lesson to edit first.
    const namedRow = page.getByTestId('asset-row').filter({ hasText: NAMED });
    await reply.visible(namedRow);
    await namedRow.getByRole('button', { name: 'احذف' }).click();
    await reply.url(page, /refused=named-by-lesson/);
    const alert = page.getByRole('alert').filter({ hasText: 'named-by-lesson' });
    await expect(alert).toBeVisible();
    await expect(alert).toContainText('درس العيّنة للمراجعات');
    await expect(page.getByTestId('asset-row').filter({ hasText: NAMED })).toBeVisible();

    // Its own key goes, and the row with it.
    await page
      .getByTestId('asset-row')
      .filter({ hasText: THROWAWAY })
      .getByRole('button', { name: 'احذف' })
      .click();
    await reply.url(page, /done=deleted/);
    await expect(page.getByTestId('asset-row').filter({ hasText: THROWAWAY })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
