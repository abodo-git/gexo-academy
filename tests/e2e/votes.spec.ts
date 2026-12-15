import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Votes on answers: one value per person, undo by pressing again, and nobody scores their own answer.
 *
 *  The lesson is zz-qa-fixture, the free lesson the gate publishes, so a plain learner can read it. The
 *  question and answer this spec writes are on a gate-owned lesson in a database destroyed per run.
 */
const ASKER = 'learner@sample.invalid';
const ANSWERER = 'audit-fixture@sample.invalid';
const VOTER = 'account-other@sample.invalid';
const SLUG = 'zz-qa-fixture';
const QUESTION = 'سؤال لاختبار التصويت على الجواب في هذا الدرس؟';
const ANSWER = 'جواب لاختبار التصويت: اقرأ الخطوة الثانية أولًا.';

async function post(page: import('@playwright/test').Page, fields: Record<string, string>) {
  const response = await page.request.post('/api/community/questions', {
    form: { slug: SLUG, locale: 'ar', ...fields },
    maxRedirects: 0,
  });
  return response.headers().location ?? '';
}

async function voteOn(page: import('@playwright/test').Page, answerId: string, value: string) {
  const response = await page.request.post('/api/community/votes', {
    form: { slug: SLUG, answerId, value, locale: 'ar' },
    maxRedirects: 0,
  });
  return { status: response.status(), location: response.headers().location ?? '' };
}

test('a learner upvotes an answer, takes the vote back, and cannot vote on their own', async ({
  browser,
}) => {
  ownedBy('desktop');

  const asker = await browser.newContext();
  await signIn(asker, ASKER);
  const askerPage = await asker.newPage();
  const answerer = await browser.newContext();
  await signIn(answerer, ANSWERER);
  const answererPage = await answerer.newPage();
  const voter = await browser.newContext();
  await signIn(voter, VOTER);
  const voterPage = await voter.newPage();

  try {
    // A question and an answer, so there is something to vote on.
    const asked = await post(askerPage, { intent: 'ask', body: QUESTION });
    const questionId = asked.split('asked=')[1]?.split('#')[0] ?? '';
    expect(questionId).toMatch(/^[0-9a-f-]{36}$/);
    const answered = await post(answererPage, { intent: 'answer', questionId, body: ANSWER });
    const answerId = answered.split('answered=')[1]?.split('#')[0] ?? '';
    expect(answerId).toMatch(/^[0-9a-f-]{36}$/);

    // The author cannot vote on their own answer: the service refuses, by name.
    const own = await voteOn(answererPage, answerId, '1');
    expect(own.location).toContain('refused=own-answer');

    // Someone else upvotes it: the score is one.
    expect((await voteOn(voterPage, answerId, '1')).location).toContain('voted=1');
    const score = voterPage.getByTestId('answer-score').filter({ hasText: 'النتيجة' });
    await voterPage.goto(`/ar/lessons/${SLUG}`);
    await reply.visible(voterPage.getByTestId('question').filter({ hasText: QUESTION }));
    await expect(
      voterPage.getByTestId('question').filter({ hasText: QUESTION }).getByTestId('answer-score').first(),
    ).toContainText('1');
    expect(await score.count()).toBeGreaterThan(0);

    // Pressing the same direction takes the vote back.
    expect((await voteOn(voterPage, answerId, '1')).location).toContain('voted=1');
    await voterPage.goto(`/ar/lessons/${SLUG}`);
    const mine = voterPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(mine);
    await expect(mine.getByTestId('answer-score').first()).toContainText('0');

    // And a lesson a person cannot read cannot be voted on at all.
    const draft = await voterPage.request.post('/api/community/votes', {
      form: { slug: 'start-02-goal-sentence', answerId, value: '1', locale: 'ar' },
      maxRedirects: 0,
    });
    expect(draft.status()).toBe(404);
  } finally {
    await asker.close();
    await answerer.close();
    await voter.close();
  }
});
