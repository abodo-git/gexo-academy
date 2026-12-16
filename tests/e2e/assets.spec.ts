import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Images, proved on the page a learner reads.
 *
 *  Ref 05 asks an image block to show its picture. Three things have to be true at once, and each
 *  one is measured here: the upload stores the bytes, the route serves them as what they are
 *  (`image/png` and `nosniff`, never the extension's word), and the lesson page renders an `<img>`
 *  whose bytes actually decoded, not the "image missing" notice.
 *
 *  The write is the fixture's own image: `scripts/e2e-fixture.ts` gives `zz-revision-fixture` an
 *  `:::image{assetId=fixture-cover}` block, and this spec uploads that one key. The same key
 *  uploaded again replaces, so running this twice leaves the database exactly as running it once
 *  did - nothing to clean up, and no second row to count.
 */

const OWNER = 'owner@sample.invalid';
const KEY = 'fixture-cover';
const SLUG = 'zz-revision-fixture';
const ALT = 'صورة العيّنة للمراجعات';

/** A real 4x3 PNG, built from bytes rather than base64 pasted from a blog: the point of the
 *  naturalWidth assertion below is that the browser decoded it. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('an uploaded image is served as what it is and shown in the lesson', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    // 1. the upload form stores the bytes under the key the lesson names
    await page.goto('/ar/editor/assets');
    await page.getByLabel('المفتاح').fill(KEY);
    await page.setInputFiles('#file', { name: 'cover.png', mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'ارفع الصورة' }).click();
    await reply.url(page, /done=stored/);
    await reply.contains(page.getByRole('status'), KEY);

    // 2. the route answers with the type the bytes proved, and refuses to be sniffed
    const signed = (await (await page.request.get(`/api/dev/assets/sign?key=${KEY}`)).json()) as {
      url: string;
    };
    const served = await page.request.get(signed.url);
    expect(served.status()).toBe(200);
    expect(served.headers()['content-type']).toBe('image/png');
    expect(served.headers()['x-content-type-options']).toBe('nosniff');
    expect((await served.body()).subarray(0, 8)).toEqual(PNG_MAGIC);

    // 3. the page shows the image itself, with its alt text, and the browser decoded it
    await page.goto(`/ar/lessons/${SLUG}`);
    const image = page.locator(`img[src^="/api/assets/${KEY}"]`);
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute('alt', ALT);
    await expect(page.getByText('صورة مخزّنة بمفتاح، لا رابط خارجي.')).toBeVisible();
    expect(await image.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

    // 4. a file that only claims to be a PNG is refused, and nothing is served under its key
    await page.goto('/ar/editor/assets');
    await page.getByLabel('المفتاح').fill('fixture-not-an-image');
    await page.setInputFiles('#file', {
      name: 'note.png',
      mimeType: 'image/png',
      buffer: Buffer.from('this is not an image, whatever the name says'),
    });
    await page.getByRole('button', { name: 'ارفع الصورة' }).click();
    await reply.url(page, /done=not-an-image/);
    // The refusal is the page's own alert: Next renders a route announcer with the same role.
    await reply.visible(page.getByRole('alert').filter({ hasText: 'not-an-image' }));
    const unsigned = (await (
      await page.request.get('/api/dev/assets/sign?key=fixture-not-an-image')
    ).json()) as { url: string };
    expect((await page.request.get(unsigned.url)).status()).toBe(404);
  } finally {
    await context.close();
  }
});
