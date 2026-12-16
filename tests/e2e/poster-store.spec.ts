import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The stored poster: uploaded under the key the lesson page asks for, served, and offered to a link preview.
 *
 *  The renderer itself is `scripts/summary-poster.ts` (`npm run poster -- <slug>`), which launches its own browser
 *  - a screenshot inside the request that published a lesson would tie a page response to a browser launch. The
 *  gate's database accepts one connection at a time, so a second process cannot write to it during a run; what is
 *  proved here is everything after the bytes exist: the key, the store, the serving, and the page's own metadata.
 */
const OWNER = 'owner@sample.invalid';
const KEY = 'summary-zz-search-fixture';

test('a stored poster is served as a PNG and offered as the lesson image', async ({ browser }) => {
  ownedBy('desktop');
  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    // A 1080x1350 PNG, made here so the spec does not depend on a file in the repository.
    const poster = await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const draw = canvas.getContext('2d');
      if (!draw) throw new Error('no canvas');
      draw.fillStyle = '#0b6b5a';
      draw.fillRect(0, 0, 1080, 1350);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('no blob');
      const buffer = await blob.arrayBuffer();
      return [...new Uint8Array(buffer)];
    });
    await page.goto('/ar/editor/assets');
    await page.getByLabel('المفتاح').fill(KEY);
    await page.setInputFiles('#file', {
      name: 'poster.png',
      mimeType: 'image/png',
      buffer: Buffer.from(poster),
    });
    await page.getByRole('button', { name: 'ارفع الصورة' }).click();
    await reply.url(page, /done=stored/);

    const signed = (await (await page.request.get(`/api/dev/assets/sign?key=${KEY}`)).json()) as {
      url: string;
    };
    const stored = await page.request.get(signed.url);
    expect(stored.status()).toBe(200);
    expect(stored.headers()['content-type']).toContain('image/png');
    const bytes = await stored.body();
    expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

    // The lesson page offers it to a link preview, by the key it was stored under.
    const opened = await page.goto('/ar/lessons/zz-search-fixture');
    expect(opened?.status()).toBe(200);
    // Next resolves the image against the site's own origin, so the assertion is about the path it points at.
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
      'content',
      new RegExp(`/api/assets/${KEY}\\?exp=`),
    );
  } finally {
    await context.close();
  }
});
