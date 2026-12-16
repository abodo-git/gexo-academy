import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The compare block, proved on the page a learner reads.
 *
 *  Ref 05: before/after with a drag handle, keyboard-operable, with a text alternative. The spec
 *  uploads the two images the fixture lesson names, opens the lesson, and asserts the pair renders
 *  with a handle between them that a keyboard can move - not a picture of a slider.
 */

const OWNER = 'owner@sample.invalid';
const SLUG = 'zz-revision-fixture';
const BEFORE = 'fixture-before';
const AFTER = 'fixture-after';

/** A real 4x3 PNG; the two keys share the bytes, which the block does not care about - it cares
 *  that both keys resolve. The lint rule that refuses one key on both sides is a unit test. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);

test('a compare block shows both stored images with a handle a keyboard can move', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    for (const key of [BEFORE, AFTER]) {
      await page.goto('/ar/editor/assets');
      await page.getByLabel('المفتاح').fill(key);
      await page.setInputFiles('#file', { name: `${key}.png`, mimeType: 'image/png', buffer: PNG });
      await page.getByRole('button', { name: 'ارفع الصورة' }).click();
      await reply.url(page, /done=stored/);
    }

    await page.goto(`/ar/lessons/${SLUG}`);
    const before = page.locator(`img[src^="/api/assets/${BEFORE}"]`);
    const after = page.locator(`img[src^="/api/assets/${AFTER}"]`);
    await reply.visible(before);
    await reply.visible(after);
    await expect(before).toHaveAttribute('alt', 'قبل');
    await expect(after).toHaveAttribute('alt', 'بعد');
    // The slider decoded both images, not just rendered two tags.
    expect(await after.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    const handle = page.getByRole('slider', { name: 'اسحب للمقارنة' });
    await expect(handle).toBeVisible();
    await handle.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Home');
    await expect(handle).toHaveValue('0');
    await page.keyboard.press('End');
    await expect(handle).toHaveValue('100');
  } finally {
    await context.close();
  }
});
