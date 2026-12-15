import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 6's acceptance line: «سؤال ← إجابة ← قبول ← إشعار يعمل».
 *
 *  The first three are here; the notification is the next unit and is not asserted. The lesson is
 *  `zz-qa-fixture`, published by `scripts/e2e-fixture.ts` through the app's own publishLesson, because
 *  the corpus lessons are drafts and a learner is refused on a draft - the guard that refusal exercises
 *  lives in questions-guard.spec.
 *
 *  The rows this spec writes are a question and an answer on a gate-owned fixture; there is no delete yet
 *  and the gate's database is destroyed per run, so they cannot reach another run.
 */
const ASKER = 'learner@sample.invalid';
const ANSWERER = 'audit-fixture@sample.invalid';
const SLUG = 'zz-qa-fixture';
const QUESTION = 'كيف أفرّق بين الهدف والمهمة في هذا الدرس؟';
const ANSWER = 'الهدف نتيجة، والمهمة خطوة تصل بها؛ اكتب النتيجة أولًا.';

test('a learner asks, another answers, and only the asker can accept the answer', async ({ browser }) => {
  ownedBy('desktop');

  const asker = await browser.newContext();
  await signIn(asker, ASKER);
  const askerPage = await asker.newPage();
  const answerer = await browser.newContext();
  await signIn(answerer, ANSWERER);
  const answererPage = await answerer.newPage();

  try {
    // 1. Ask on a lesson the learner can actually read.
    const opened = await askerPage.goto(`/ar/lessons/${SLUG}`);
    expect(opened?.status()).toBe(200);
    const askForm = askerPage.getByTestId('ask-form');
    await reply.visible(askForm);
    await askForm.getByLabel('اسأل سؤالك').fill(QUESTION);
    await askForm.getByRole('button', { name: 'أرسل السؤال' }).click();
    await reply.visible(askerPage.getByTestId('question-asked'));

    // 2. Someone else answers it.
    const other = await answererPage.goto(`/ar/lessons/${SLUG}`);
    expect(other?.status()).toBe(200);
    const question = answererPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(question);
    await question.getByLabel('اكتب جوابًا').fill(ANSWER);
    await question.getByRole('button', { name: 'أرسل الجواب' }).click();
    await reply.visible(answererPage.getByTestId('answer-sent'));

    // 3. The asker sees the answer and accepts it; the accepted one is marked and the button is gone.
    await askerPage.goto(`/ar/lessons/${SLUG}`);
    const mine = askerPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(mine);
    await expect(mine.getByTestId('answer')).toHaveCount(1);
    await mine.getByRole('button', { name: 'اعتمد هذا الجواب' }).click();
    await reply.visible(askerPage.getByTestId('answer-accepted'));

    const accepted = askerPage.getByTestId('question').filter({ hasText: QUESTION });
    await reply.visible(accepted);
    await expect(accepted).toContainText('جواب معتمد');
    await expect(accepted.getByRole('button', { name: 'اعتمد هذا الجواب' })).toHaveCount(0);

    // 4. The notification: the person whose answer was accepted hears about it, and the asker who acted
    //    does not get one for their own action.
    const minePage = await answererPage.goto('/ar/me');
    expect(minePage?.status()).toBe(200);
    const notifications = answererPage.getByTestId('notification');
    await reply.visible(notifications.first());
    await expect(notifications.first()).toContainText('اعتُمد جوابك');

    await askerPage.goto('/ar/me');
    await expect(askerPage.getByTestId('notification').filter({ hasText: 'اعتُمد جوابك' })).toHaveCount(0);
  } finally {
    await asker.close();
    await answerer.close();
  }
});
