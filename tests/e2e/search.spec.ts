import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 7's first item: search finds what a reader may open, and nothing else.
 *
 *  The corpus lessons are drafts, so nobody's search may return them - that is the rule this spec exists to
 *  prove, for an anonymous visitor and for the owner alike. A draft is a draft for everyone, and the words of
 *  one are the cheapest way to say it: `جرّب ست مهام قبل أن تتعلم` is the title of the sample lesson.
 *
 *  The positive path needs a published lesson, and the only ones the gate publishes live in the fixture track
 *  the catalogue hides on purpose, so a search hit is not reachable from this database. Matching itself is
 *  covered in tests/unit/catalog-search.test.ts, where a corpus costs nothing.
 */
const OWNER = 'owner@sample.invalid';
const DRAFT_WORDS = 'جرّب ست مهام';

test('search refuses a draft, for a visitor and for the owner', async ({ browser, page }) => {
  ownedBy('desktop');

  // The box is there for a visitor, and a query returns nothing rather than a draft.
  const opened = await page.goto('/ar/search');
  expect(opened?.status()).toBe(200);
  await reply.visible(page.getByTestId('search-input'));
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
