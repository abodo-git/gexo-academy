/**
 * Render one lesson's summary poster and store it.
 *
 * Run after a version is published: `npm run poster -- <slug> [base-url]`. The picture follows the version that
 * was published, so it cannot drift from it - which is why this is a step of the publish path and not something a
 * page does while rendering.
 *
 * It screenshots the poster element and not the page: the site's header is chrome, and a poster with a navigation
 * bar in it is a screenshot of the site rather than of the lesson. The bytes go through `putAsset`, so the file
 * is proved to be a PNG by its own header before it is stored, and the key is the one the lesson page asks for.
 */
import './load-env.ts';
import { chromium } from '@playwright/test';
import { putAsset } from '../src/modules/assets/store.ts';
import { posterKey } from '../src/modules/seo/summary-poster.ts';

export async function renderPoster(slug: string, baseUrl: string): Promise<{ key: string; bytes: number }> {
  // The system Chrome, the same channel the e2e suite drives: this box has that browser, not Playwright's
  // bundled one, and the poster must look the same as the pages the tests prove.
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1350 } });
    const response = await page.goto(`${baseUrl}/ar/lessons/${slug}/summary-image`);
    if (response?.status() !== 200) {
      throw new Error(`the poster page answered ${response?.status()} for ${slug}: nothing to store`);
    }
    const poster = page.locator('[data-testid="summary-poster"]');
    const bytes = await poster.screenshot({ type: 'png' });
    const stored = await putAsset(posterKey(slug), bytes, 'gate');
    if (!stored.ok) throw new Error(`the poster was refused by the store: ${stored.reason}`);
    return { key: stored.asset.key, bytes: stored.asset.byteSize };
  } finally {
    await browser.close();
  }
}

const [slug, baseUrl = process.env.BETTER_AUTH_URL ?? 'http://127.0.0.1:3100'] = process.argv.slice(2);
if (!slug) {
  console.error('usage: npm run poster -- <lesson-slug> [base-url]');
  process.exit(1);
}
const result = await renderPoster(slug, baseUrl);
console.log(`poster: ${result.key} (${result.bytes} bytes)`);
