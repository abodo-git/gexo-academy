import { expect, ownedBy, test } from './fixtures';

/** The installable app: a manifest a phone can read, and icons that actually resolve.
 *
 *  A manifest that names an icon nobody serves is worse than no manifest: the install prompt appears and then
 *  fails. So both are asserted, and the icon is fetched rather than assumed. */
test('the manifest names the app in Arabic, and every icon it lists is served', async ({ page }) => {
  ownedBy('desktop');

  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.status()).toBe(200);
  const body = (await manifest.json()) as {
    name: string;
    lang: string;
    dir: string;
    start_url: string;
    display: string;
    icons: { src: string; sizes: string; purpose?: string }[];
  };
  expect(body.name).toBe('أكاديمية جيكسو');
  expect(body.lang).toBe('ar');
  expect(body.dir).toBe('rtl');
  expect(body.start_url).toBe('/ar');
  expect(body.display).toBe('standalone');
  expect(body.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  expect(body.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);

  for (const icon of body.icons) {
    const response = await page.request.get(icon.src);
    expect(response.status(), icon.src).toBe(200);
    expect(response.headers()['content-type']).toContain('image/png');
  }

  // The page links it, so a browser finds it without guessing.
  const opened = await page.goto('/ar');
  expect(opened?.status()).toBe(200);
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
});
