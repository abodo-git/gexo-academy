import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The inline quiz, marked on the server.
 *
 *  Phase 4's acceptance: the correct answers are not in the client payload before submission. The
 *  block used to print its key in the HTML; this spec reads the page's own HTML and asserts the key
 *  and the explanation are not there, then answers wrong and right and reads the verdict the server
 *  sends back. A hidden button would pass a screenshot and fail this.
 */

const OWNER = 'owner@sample.invalid';
const FIXTURE = 'zz-revision-fixture';

test('the quiz key is not in the page, and the server marks the answer', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(90_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();
  const response = await page.goto(`/ar/lessons/${FIXTURE}`);
  expect(response?.status()).toBe(200);
  const html = (await response?.text()) ?? '';

  // The payload, not the pixels: the key and the explanation are absent from what the browser got.
  expect(html).not.toContain('"answers"');
  expect(html).not.toContain('وهذا تفسير لا يظهر إلا بعد التسليم');

  const quiz = page.getByTestId('quiz');
  await expect(quiz).toBeVisible();

  // A wrong answer: the server says so, and only then does the explanation arrive.
  await quiz.getByRole('checkbox').first().check();
  await quiz.getByRole('button', { name: 'تحقّق' }).click();
  await expect(quiz.getByTestId('quiz-verdict')).toContainText('ليس صحيحًا');
  await expect(quiz.getByTestId('quiz-verdict')).toContainText('وهذا تفسير لا يظهر إلا بعد التسليم');

  // The right one: correct, still marked by the server.
  await quiz.getByRole('checkbox').first().uncheck();
  await quiz.getByRole('checkbox').nth(1).check();
  await quiz.getByRole('button', { name: 'تحقّق' }).click();
  await expect(quiz.getByTestId('quiz-verdict')).toContainText('صحيح.');

  await context.close();
});
