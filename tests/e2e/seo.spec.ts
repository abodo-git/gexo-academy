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
  // A paid lesson is not promised either: it answers 404 to a visitor who is not entitled, so a sitemap entry would
  // be a promise of a refusal.
  expect(xml).not.toContain('zz-paid-fixture');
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
  const json = JSON.parse((await script.textContent()) ?? '[]') as unknown as { '@type': string }[];
  const types = json.map((node) => node['@type']);
  // Three nodes: the lesson, the track it belongs to, and where the page sits.
  expect(types).toEqual(['LearningResource', 'Course', 'BreadcrumbList']);
  const lesson = json[0] as unknown as { name: string; inLanguage: string };
  expect(lesson.name).toBe('درس عيّنة البحث');
  expect(lesson.inLanguage).toBe('ar');
  const course = json[1] as unknown as { name: string; hasPart: { url: string }[] };
  expect(course.name.length).toBeGreaterThan(0);
  expect(course.hasPart[0]?.url).toContain('/ar/lessons/zz-search-fixture');
  const crumbs = json[2] as unknown as { itemListElement: { position: number; item: string }[] };
  expect(crumbs.itemListElement.map((entry) => entry.position)).toEqual([1, 2, 3]);
  expect(crumbs.itemListElement[2]?.item).toContain('/ar/lessons/zz-search-fixture');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    /\/ar\/lessons\/zz-search-fixture$/,
  );
});
