import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The question bank over the wire.
 *
 *  The acceptance is a sentence about a payload: the correct answer must not reach the client before
 *  submission. So this reads the JSON the page would read and asserts the answer is not in it, then
 *  answers wrong and right and reads the verdict the server sends. A page that hid a key in the DOM
 *  would pass a screenshot and fail this.
 */

const OWNER = 'owner@sample.invalid';
const FIXTURE = 'zz-revision-fixture';

test('the bank sends no answer, and the server marks what comes back', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(90_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const request = context.request;

  const listed = await request.get(`/api/lesson/questions?slug=${FIXTURE}`);
  expect(listed.status()).toBe(200);
  const payload = await listed.text();
  expect(payload).toContain('بنك الأسئلة');
  // No answer field, no explanation, no key: the whole body, not a rendered page.
  expect(payload).not.toContain('"answer"');
  expect(payload).not.toContain('التفسير لا يصل إلا بعد التسليم');

  const { questions } = JSON.parse(payload) as { questions: { id: string; options: string[] }[] };
  const question = questions[0];
  expect(question).toBeDefined();
  const id = question?.id ?? '';

  const wrong = await request.post('/api/lesson/questions', {
    data: { questionId: id, answer: { kind: 'single', chosen: 0 } },
  });
  expect(wrong.status()).toBe(200);
  expect(await wrong.json()).toMatchObject({ correct: false });

  const right = await request.post('/api/lesson/questions', {
    data: { questionId: id, answer: { kind: 'single', chosen: 1 } },
  });
  expect(right.status()).toBe(200);
  const verdict = (await right.json()) as { correct: boolean; expected: string };
  expect(verdict.correct).toBe(true);
  expect(verdict.expected).toBe('الخيار الصحيح');

  // The page a person actually uses: the question is on it, and the verdict comes from the server.
  const page = await context.newPage();
  await page.goto(`/ar/lessons/${FIXTURE}`);
  const shown = page.getByTestId('question').first();
  await expect(shown).toBeVisible();
  const html = await page.content();
  expect(html).not.toContain('"answer"');
  await shown.getByRole('radio').first().check();
  await shown.getByRole('button', { name: 'تحقّق' }).click();
  await expect(shown.getByTestId('question-verdict')).toContainText('ليس صحيحًا');
  // The attempt is recorded and shown: a person sees how many times they have tried.
  // The count is the person's, not the test's: the two posts above already recorded attempts.
  await expect(shown.getByTestId('question-verdict')).toContainText(/محاولاتك: \d+/);

  // The short answer, typed the way a keyboard types it: 'مدرسه' is 'مدرسة'.
  const short = page.getByTestId('question').nth(1);
  await short.getByRole('textbox').fill('مدرسه');
  await short.getByRole('button', { name: 'تحقّق' }).click();
  await expect(short.getByTestId('question-verdict')).toContainText('صحيح.');

  await context.close();
});
