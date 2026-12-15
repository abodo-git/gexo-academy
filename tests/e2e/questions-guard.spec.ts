import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** A lesson a person cannot read is a lesson they cannot ask on.
 *
 *  The route resolves the lesson through the same `getLessonForReading` the page uses, so the write path
 *  asks the read question instead of looking a lesson up by slug. The corpus lessons are drafts, which
 *  makes them the honest fixture for this: a learner is refused, the owner - who may read a draft - is
 *  not. No published fixture is needed, so this test can exist before the rest of Q&A does.
 */
const OWNER = 'owner@sample.invalid';
const LEARNER = 'learner@sample.invalid';
const DRAFT = 'start-02-goal-sentence';
const QUESTION = 'هل يمكن أن أسأل على درس مسوّدة لا أقرأه؟';

async function ask(
  page: import('@playwright/test').Page,
  slug: string,
): Promise<{ status: number; location: string }> {
  const response = await page.request.post('/api/community/questions', {
    form: { slug, intent: 'ask', body: QUESTION, locale: 'ar' },
    maxRedirects: 0,
  });
  return { status: response.status(), location: response.headers().location ?? '' };
}

test('a learner cannot ask on a draft lesson, and the owner who may read it can', async ({ browser }) => {
  ownedBy('desktop');

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();
  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();

  try {
    // The learner is refused by the read check, before any row is written.
    const refused = await ask(learnerPage, DRAFT);
    expect(refused.status).toBe(404);

    // The owner may read a draft, so the same request is a question.
    const accepted = await ask(ownerPage, DRAFT);
    expect(accepted.status).toBeLessThan(400);
    expect(accepted.location).toContain('asked=');
    expect(accepted.location).toMatch(/asked=[0-9a-f-]{36}/);

    // And the refusal is the lesson, not the words: the same body on a lesson that does not exist is
    // refused the same way, and neither wrote anything a reader could find.
    const missing = await ask(ownerPage, 'no-such-lesson');
    expect(missing.status).toBe(404);
  } finally {
    await learner.close();
    await owner.close();
  }
});
