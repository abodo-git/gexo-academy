import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** A stored image is served only through a link this app signed, and only until it expires.
 *
 *  The key alone used to be enough: it is written in a lesson's blocks and printed in the editor, so anyone who had
 *  seen the page could fetch the image for as long as the file existed. The three refusals below are the point, and
 *  each is read from the response rather than from the helper that built the link - a helper agreeing with itself
 *  proves nothing about what the route does.
 *
 *  It uploads its own image rather than borrowing one: a spec that waits for another spec's upload passes or fails by
 *  file order, and this one runs before `assets.spec` does.
 */
const OWNER = 'owner@sample.invalid';
const KEY = 'fixture-signed-link';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);

test('an image is served through a signed link, and refused when it is forged, expired or unsigned', async ({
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

    // The link the app itself renders, in the thumbnail of the row it just stored.
    const row = page.getByTestId('asset-row').filter({ hasText: KEY });
    await reply.visible(row);
    const rendered = await row.locator('img').first().getAttribute('src');
    expect(rendered, 'the asset page rendered no image to read a link off').toBeTruthy();
    const src = rendered ?? '';

    const served = await page.request.get(src);
    expect(served.status()).toBe(200);
    expect(served.headers()['content-type']).toContain('image/');

    const [path, query] = src.split('?');
    const params = new URLSearchParams(query ?? '');
    const sig = params.get('sig') ?? '';
    expect(sig.length, 'the rendered link carries no signature').toBeGreaterThan(0);

    // One character changed, not the signature removed: a missing signature can be refused for the wrong reason.
    const tampered = `${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`;
    const forged = await page.request.get(`${path}?exp=${params.get('exp')}&sig=${tampered}`);
    expect(forged.status(), 'a link with one character changed was served').toBe(403);

    // Still signed, but the expiry has passed.
    const expiredAt = Math.floor(Date.now() / 1000) - 60;
    const expired = await page.request.get(`${path}?exp=${expiredAt}&sig=${sig}`);
    expect(expired.status(), 'an expired link was served').toBe(403);

    // The key on its own is not a link at all.
    const unsigned = await page.request.get(path ?? '');
    expect(unsigned.status(), 'the bare key was served').toBe(403);
  } finally {
    await context.close();
  }
});
