import { expect, ownedBy, reply, test } from './fixtures';

/** The summary poster: a page a browser can screenshot, for a lesson a reader may open.
 *
 *  The gate cannot run a second browser inside a browser, so what is asserted here is the page the generator
 *  screenshots - its size, its words, and the guard that keeps a draft from having a poster at all. The render
 *  itself is checked by looking at the picture. */
test('the poster page shows a published lesson and refuses a draft', async ({ page }) => {
  ownedBy('desktop');

  const opened = await page.goto('/ar/lessons/zz-search-fixture/summary-image');
  expect(opened?.status()).toBe(200);
  const poster = page.getByTestId('summary-poster');
  await reply.visible(poster);
  await expect(poster.getByTestId('poster-title')).toHaveText('درس عيّنة البحث');
  await expect(poster.getByTestId('poster-summary')).toContainText('مسار ظاهر');
  const box = await poster.boundingBox();
  expect(box?.width).toBe(1080);
  expect(box?.height).toBe(1350);

  // A draft has no poster: the page asks the lesson page's own read question.
  expect((await page.goto('/ar/lessons/start-02-goal-sentence/summary-image'))?.status()).toBe(404);

  // And the picture itself, taken the way the generator takes it: the poster element, not the page, so the site's
  // own header never lands in the image.
  await page.goto('/ar/lessons/zz-search-fixture/summary-image');
  await reply.visible(poster);
  await poster.screenshot({ path: 'test-results/shots/summary-poster.png' });
});
