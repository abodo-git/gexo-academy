import { expect, ownedBy, test } from './fixtures';

/** Phase 7's crawlable surface: a sitemap that lists only what exists, and a lesson that says what it is.
 *
 *  The gate's database holds one published lesson (the search fixture) and a corpus of drafts, so the sitemap is
 *  the place the rule "a draft is never promised to a crawler" can be checked directly. */
test('the sitemap lists the published lesson and no draft, and a lesson says what it is', async ({
  page,
}) => {
  ownedBy('desktop');

  const sitemap = await page.request.get('/sitemap.xml');
  expect(sitemap.status()).toBe(200);
  const xml = await sitemap.text();
  expect(xml).toContain('/ar/lessons/zz-search-fixture');
  expect(xml).toContain('/en/lessons/zz-search-fixture');
  // A draft's slug is not in it: a sitemap that promises a 404 is worse than one that lists less.
  expect(xml).not.toContain('start-02-goal-sentence');
  expect(xml).toContain('hreflang="ar"');
  expect(xml).toContain('hreflang="en"');

  const robots = await page.request.get('/robots.txt');
  expect(robots.status()).toBe(200);
  expect(await robots.text()).toContain('Sitemap:');

  // The published lesson carries its own facts as data, not only as prose.
  const opened = await page.goto('/ar/lessons/zz-search-fixture');
  expect(opened?.status()).toBe(200);
  const script = page.getByTestId('lesson-structured-data');
  await expect(script).toHaveCount(1);
  const json = JSON.parse((await script.textContent()) ?? '{}');
  expect(json['@type']).toBe('LearningResource');
  expect(json.name).toBe('درس عيّنة البحث');
  expect(json.inLanguage).toBe('ar');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/ar\/lessons\/zz-search-fixture$/,
  );
});
