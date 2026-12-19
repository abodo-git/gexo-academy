import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';
import { signIn } from './auth';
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

/** What a crawler is told about a page, read off the rendered document rather than assumed from the metadata object.
 *
 *  A paid lesson's page sets `robots: { index: lessonIsIndexable(access) }`, and nothing read that meta tag until now:
 *  the sitemap half was proved in the test above, and the page half was a claim in `docs/audit.md` with no test
 *  behind it. The page only renders for someone entitled, so this signs in as a learner with its own entitlement
 *  rather than leaning on the one `entitlement.spec.ts` creates - a spec that spends another spec's row is a spec
 *  that passes or fails by file order.
 */
const robotsOf = async (page: Page): Promise<string> => {
  const metas = page.locator('meta[name="robots"]');
  const values: string[] = [];
  for (let index = 0; index < (await metas.count()); index += 1) {
    values.push((await metas.nth(index).getAttribute('content')) ?? '');
  }
  return values.join(' ');
};

test('a paid lesson is noindex for the person entitled to read it, and a free lesson is not', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(180_000);

  const EMAIL = 'seo-paid@sample.invalid';
  const SLUG = 'zz-paid-fixture';
  // Set by playwright.config.ts, one value per run: the server and the spec cannot disagree.
  const SECRET = process.env.BILLING_TEST_SECRET ?? '';

  // 1. Without an entitlement there is no page to read a meta tag off: the same URL answers 404. This is the half
  //    that makes the assertion below mean something - the two runs differ only by the entitlement.
  const stranger = await browser.newContext();
  try {
    const strangerPage = await stranger.newPage();
    expect((await strangerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(404);
  } finally {
    await stranger.close();
  }

  // 2. An entitlement of its own, through the same signed webhook a provider would send.
  const learner = await browser.newContext();
  try {
    await signIn(learner, EMAIL);
    const page = await learner.newPage();
    const body = JSON.stringify({
      type: 'subscription.activated',
      subscriptionId: 'sub_seo_noindex',
      userId: EMAIL,
      priceId: 'price_seo_noindex',
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    });
    const signature = createHmac('sha256', SECRET).update(body).digest('hex');
    const applied = await page.request.post('/api/billing/webhook', {
      headers: { 'x-signature': signature, 'content-type': 'application/json' },
      data: body,
    });
    expect(applied.status()).toBe(200);
    expect(((await applied.json()) as { status: string }).status).toBe('applied');

    // 3. The paid page opens for this person, and it tells a crawler not to index it.
    expect((await page.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(200);
    expect(await robotsOf(page), 'the paid lesson does not say noindex').toContain('noindex');

    // 4. And the same reading on a free lesson finds nothing to say noindex about, which is what proves the
    //    assertion is reading the page's own setting rather than matching whatever Next emits.
    expect((await page.goto('/ar/lessons/zz-search-fixture'))?.status()).toBe(200);
    expect(await robotsOf(page), 'a free lesson is noindex').not.toContain('noindex');
  } finally {
    await learner.close();
  }
});
