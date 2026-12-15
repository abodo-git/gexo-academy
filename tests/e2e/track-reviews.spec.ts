import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 6's last item: a person says what they thought of a whole path, not just one lesson.
 *
 *  The catalogue is where tracks render, and only the owner sees it before anything is published, so this
 *  spec holds the owner's session. The stars follow the lesson threshold (covered at, below and above in
 *  tests/unit/track-reviews.test.ts); here the words are the point: written once, shown to the next reader,
 *  and the same person's second visit rewrites their own review rather than adding a second one.
 */
const OWNER = 'owner@sample.invalid';

test('a track review is saved, shown, and rewritten rather than doubled', async ({ browser }) => {
  ownedBy('desktop');
  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    const opened = await page.goto('/ar/lessons');
    expect(opened?.status()).toBe(200);

    const form = page.getByTestId('track-review-form').first();
    await reply.visible(form);
    const summary = page.getByTestId('track-reviews-summary').first();
    const before = Number((await summary.innerText()).match(/(\d+)/)?.[1] ?? '0');

    const first = `مراجعة أولى للمسار كاملًا ${Date.now()}`;
    await form.getByLabel('النجوم (١-٥)').selectOption('4');
    await form.getByRole('textbox', { name: 'ما رأيك في المسار كاملًا؟' }).fill(first);
    await form.getByRole('button', { name: 'أرسل المراجعة' }).click();

    // Saved, counted, and the words are on the page for the next reader.
    await reply.visible(page.getByText(first));
    await expect(page.getByTestId('track-reviews-summary').first()).toContainText(
      `عدد المراجعات: ${before + 1}`,
    );

    // The same person again: the count does not move, because one person is one review.
    const second = `مراجعة معدّلة ${Date.now()}`;
    const again = page.getByTestId('track-review-form').first();
    await again.getByLabel('النجوم (١-٥)').selectOption('5');
    await again.getByRole('textbox', { name: 'ما رأيك في المسار كاملًا؟' }).fill(second);
    await again.getByRole('button', { name: 'أرسل المراجعة' }).click();
    await reply.visible(page.getByText(second));
    await expect(page.getByText(first)).toHaveCount(0);
    await expect(page.getByTestId('track-reviews-summary').first()).toContainText(
      `عدد المراجعات: ${before + 1}`,
    );
  } finally {
    await context.close();
  }
});
