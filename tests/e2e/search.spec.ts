import { signIn } from './auth';
import { expect, ownedBy, reply, SEARCH_FIXTURE_TITLE, test } from './fixtures';

/** Phase 7's first item: search finds what a reader may open, and nothing else.
 *
 *  The corpus lessons are drafts, so nobody's search may return them - that is the rule this spec exists to
 *  prove, for an anonymous visitor and for the owner alike. A draft is a draft for everyone, and the words of
 *  one are the cheapest way to say it: `جرّب ست مهام قبل أن تتعلم` is the title of the sample lesson.
 *
 *  The positive path is a lesson the gate publishes in a track the catalogue shows, so a visitor really can
 *  type a word and be handed the row: a spec that can only prove the refusal leaves the rule that matters
 *  untested. The words searched for appear in that lesson's body, not its title, so the hit proves the block
 *  text is searched and not only the title.
 */
const OWNER = 'owner@sample.invalid';
const DRAFT_WORDS = 'جرّب ست مهام';

test('search finds the published lesson and refuses a draft', async ({ browser, page }) => {
  ownedBy('desktop');

  // A visitor types a word from the published lesson's body and is handed the lesson.
  const opened = await page.goto('/ar/search');
  expect(opened?.status()).toBe(200);
  await reply.visible(page.getByTestId('search-input'));
  await page.getByTestId('search-input').fill('الميزانية الشهرية');
  await page.getByTestId('search-submit').click();
  const hit = page.getByTestId('search-hit').first();
  await reply.visible(hit);
  await expect(hit).toHaveText(SEARCH_FIXTURE_TITLE);
  await expect(hit).toHaveAttribute('href', /\/ar\/lessons\/zz-search-fixture/);
  await expect(page.getByTestId('search-count')).toContainText('1');

  // A draft's own words return nothing, so the reader is not offered a lesson the click would refuse.
  await page.getByTestId('search-input').fill(DRAFT_WORDS);
  await page.getByTestId('search-submit').click();
  await reply.visible(page.getByTestId('search-empty'));
  await expect(page.getByTestId('search-hit')).toHaveCount(0);

  // And the same words are still nothing when the owner asks: publishing is the gate, not seniority.
  const context = await browser.newContext();
  await signIn(context, OWNER);
  const owner = await context.newPage();
  try {
    const asked = await owner.goto(`/ar/search?q=${encodeURIComponent(DRAFT_WORDS)}`);
    expect(asked?.status()).toBe(200);
    await reply.visible(owner.getByTestId('search-empty'));
    await expect(owner.getByTestId('search-hit')).toHaveCount(0);
  } finally {
    await context.close();
  }
});
