import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The hotspot block, proved with a keyboard.
 *
 *  Ref 05: points on an image that reveal an explanation, keyboard-operable, with a text alternative.
 *  The spec uploads the image the fixture lesson names, opens the lesson, and moves through the points
 *  with Enter - a spot that only answers a mouse is a spot half the readers cannot open.
 */

const OWNER = 'owner@sample.invalid';
const SLUG = 'zz-revision-fixture';
const KEY = 'fixture-hotspot';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);

test('a hotspot block puts named points on the stored image, and a keyboard opens them', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    await page.goto('/ar/editor/assets');
    await page.getByLabel('المفتاح').fill(KEY);
    await page.setInputFiles('#file', { name: `${KEY}.png`, mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'ارفع الصورة' }).click();
    await reply.url(page, /done=stored/);

    await page.goto(`/ar/lessons/${SLUG}`);
    const image = page.locator(`img[src^="/api/assets/${KEY}"]`);
    await reply.visible(image);
    expect(await image.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    // Each point is a button named by its title, and it is closed until someone opens it.
    const first = page.getByRole('button', { name: 'زر القائمة' });
    await reply.visible(first);
    await expect(page.getByRole('button', { name: 'شارة الحالة' })).toBeVisible();
    await expect(page.getByTestId('hotspot-panel')).toHaveCount(0);

    // The keyboard, not the mouse: focus and Enter.
    await first.focus();
    await page.keyboard.press('Enter');
    await reply.visible(page.getByTestId('hotspot-panel'));
    await expect(page.getByTestId('hotspot-panel')).toContainText('يفتح قائمة التنقّل.');
    await expect(first).toHaveAttribute('aria-expanded', 'true');

    // The same text is a list under the picture: the alternative for anyone who cannot use the points.
    await expect(page.getByText('نقاط الصورة')).toBeVisible();
    await expect(page.getByText('تُظهر حالة الاتصال.')).toBeVisible();
  } finally {
    await context.close();
  }
});
