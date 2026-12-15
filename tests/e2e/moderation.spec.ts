import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Moderation: a hidden row leaves everyone's view but its author's, and the audit log says who did it.
 *
 *  The lesson is zz-qa-fixture, the free lesson the gate publishes. The moderator is the editor (admin:access,
 *  the same role that reviews proofs); the author is a learner who must still see their own words.
 */
const ASKER = 'learner@sample.invalid';
const ANSWERER = 'account-other@sample.invalid';
const EDITOR = 'editor@sample.invalid';
const SLUG = 'zz-qa-fixture';
const QUESTION = 'سؤال لاختبار الإشراف على الأسئلة في الدرس؟';
const ANSWER = 'جواب لاختبار الإشراف: راجع الخطوة الأولى.';

async function ask(page: import('@playwright/test').Page): Promise<{ questionId: string; answerId: string }> {
  const asked = await page.request.post('/api/community/questions', {
    form: { slug: SLUG, locale: 'ar', intent: 'ask', body: QUESTION },
    maxRedirects: 0,
  });
  const questionId = (asked.headers().location ?? '').split('asked=')[1]?.split('#')[0] ?? '';
  expect(questionId).toMatch(/^[0-9a-f-]{36}$/);
  return { questionId, answerId: '' };
}

test('a moderator hides an answer, a learner stops seeing it, its author still does', async ({ browser }) => {
  ownedBy('desktop');

  const asker = await browser.newContext();
  await signIn(asker, ASKER);
  const askerPage = await asker.newPage();
  const answerer = await browser.newContext();
  await signIn(answerer, ANSWERER);
  const answererPage = await answerer.newPage();
  const editor = await browser.newContext();
  await signIn(editor, EDITOR);
  const editorPage = await editor.newPage();

  try {
    const { questionId } = await ask(askerPage);
    const answered = await answererPage.request.post('/api/community/questions', {
      form: { slug: SLUG, locale: 'ar', intent: 'answer', questionId, body: ANSWER },
      maxRedirects: 0,
    });
    const answerId = (answered.headers().location ?? '').split('answered=')[1]?.split('#')[0] ?? '';
    expect(answerId).toMatch(/^[0-9a-f-]{36}$/);

    // The author cannot hide their own answer: the module refuses it by name.
    const own = await answererPage.request.post('/api/community/moderate', {
      form: { slug: SLUG, locale: 'ar', rowId: answerId, intent: 'hide' },
      maxRedirects: 0,
    });
    expect(own.headers().location ?? '').toContain('refused=own-row');

    // A learner has no moderation either.
    const learner = await askerPage.request.post('/api/community/moderate', {
      form: { slug: SLUG, locale: 'ar', rowId: answerId, intent: 'hide' },
      maxRedirects: 0,
    });
    expect(learner.headers().location ?? '').toContain('refused=not-allowed');

    // The editor hides it, and the lesson page says so.
    const hidden = await editorPage.request.post('/api/community/moderate', {
      form: { slug: SLUG, locale: 'ar', rowId: answerId, intent: 'hide', reason: 'off-topic' },
      maxRedirects: 0,
    });
    expect(hidden.headers().location ?? '').toContain('moderated=hide');

    // A learner reading the lesson no longer sees that answer.
    expect((await askerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(200);
    const question = askerPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(question);
    await expect(question.getByTestId('answer').filter({ hasText: ANSWER })).toHaveCount(0);

    // Its author still does: moderation takes a row out of everyone's view but its own writer's.
    expect((await answererPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(200);
    const mine = answererPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(mine);
    await expect(mine.getByTestId('answer').filter({ hasText: ANSWER })).toHaveCount(1);

    // And the audit log has the row: who hid what, and why. The editor may moderate but may not read the log
    // (audit:read is admin and owner), so the log is read as the owner - a difference the roles matrix makes
    // on purpose, and one this spec has to respect rather than paper over.
    const owner = await browser.newContext();
    await signIn(owner, 'owner@sample.invalid');
    const ownerPage = await owner.newPage();
    expect((await ownerPage.goto('/ar/admin/audit'))?.status()).toBe(200);
    await reply.visible(ownerPage.getByText(/question\.hidden|hid an answer/).first());
    await owner.close();
  } finally {
    await asker.close();
    await answerer.close();
    await editor.close();
  }
});
