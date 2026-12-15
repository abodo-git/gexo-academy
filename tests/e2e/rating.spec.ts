import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 6's rating acceptance: «لا نجوم عامة تحت الحد الأدنى للأصوات».
 *
 *  The gate cannot cheaply produce five voters, so the spec proves the rule where it bites: one rating is
 *  saved, the count moves, and the average is still withheld. The threshold itself is covered at, below and
 *  above in tests/unit/community-ratings.test.ts, where five rows cost nothing.
 *
 *  The lesson is zz-qa-fixture, published by the gate, because the corpus lessons are drafts and a learner
 *  is refused on a draft. This spec's rating row is on a gate-owned lesson in a database destroyed per run.
 */
const RATER = 'learner@sample.invalid';
const OTHER = 'audit-fixture@sample.invalid';
const SLUG = 'zz-qa-fixture';

async function rate(page: import('@playwright/test').Page, stars: string, useful: boolean): Promise<string> {
  const response = await page.request.post('/api/community/ratings', {
    form: { slug: SLUG, locale: 'ar', stars, ...(useful ? { useful: 'on' } : {}) },
    maxRedirects: 0,
  });
  return response.headers().location ?? '';
}

test('a rating is saved, and the stars stay hidden under the minimum', async ({ browser }) => {
  ownedBy('desktop');

  const rater = await browser.newContext();
  await signIn(rater, RATER);
  const raterPage = await rater.newPage();
  const other = await browser.newContext();
  await signIn(other, OTHER);
  const otherPage = await other.newPage();

  try {
    // The form a signed-in reader sees, on a lesson they can read.
    const opened = await raterPage.goto(`/ar/lessons/${SLUG}`);
    expect(opened?.status()).toBe(200);
    const form = raterPage.getByTestId('rating-form');
    await reply.visible(form);
    await form.getByLabel('النجوم (١-٥)').selectOption('2');
    await form.getByRole('button', { name: 'أرسل التقييم' }).click();
    await reply.visible(raterPage.getByTestId('rating-saved'));

    // Saved, counted, and still no average: one rating is not a public score.
    const summary = raterPage.getByTestId('rating-summary');
    await reply.visible(summary);
    await expect(summary).toContainText('عدد التقييمات: 1');
    await expect(summary).toContainText('لا نجوم بعد');
    await expect(summary).not.toContainText('المتوسط');

    // A second person rates, and the count moves again while the stars stay withheld.
    expect(await rate(otherPage, '5', true)).toContain('rated=1');
    await raterPage.goto(`/ar/lessons/${SLUG}`);
    const after = raterPage.getByTestId('rating-summary');
    await reply.visible(after);
    await expect(after).toContainText('عدد التقييمات: 2');
    await expect(after).not.toContainText('المتوسط');

    // The first person's own rating is shown back to them, so the form is not pretending they never spoke.
    await expect(raterPage.getByText('تقييمك الحالي: 2/5')).toBeVisible();

    // And a rating on a draft is refused, because the route asks the page's own read question.
    const refused = await raterPage.request.post('/api/community/ratings', {
      form: { slug: 'start-02-goal-sentence', locale: 'ar', stars: '5' },
      maxRedirects: 0,
    });
    expect(refused.status()).toBe(404);
  } finally {
    await rater.close();
    await other.close();
  }
});
