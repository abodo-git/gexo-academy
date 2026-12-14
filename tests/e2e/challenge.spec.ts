import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The chapter's task: one brief, its criteria, one proof, and a result that either
 *  passes or sends the learner back to a named lesson. */

const OWNER = 'owner@sample.invalid';
/** One person per viewport: a challenge's form disappears once a person passed it, so
 *  two projects sharing one account would fight over the same row. */
function learnerFor(project: string): string {
  return project.includes('mobile') ? 'editor2@sample.invalid' : 'editor3@sample.invalid';
}

test('the last lesson leads to the chapter task, and a redo points at a named lesson', async ({
  browser,
}, testInfo) => {
  ownedBy('desktop');
  const EDITOR = learnerFor(testInfo.project.name);
  const learner = await browser.newContext();
  const owner = await browser.newContext();
  await signIn(learner, EDITOR);
  await signIn(owner, OWNER);

  const page = await learner.newPage();
  await page.goto('/ar/lessons/start-04-goal-check');
  await page.getByRole('link', { name: /التالي/ }).click();
  await expect(page).toHaveURL(/start-05-challenge/);
  await expect(page.getByRole('heading', { name: 'المعايير' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'الدرس الذي يعلّمها' }).first()).toBeVisible();

  await page.getByLabel('ملاحظة مع الإثبات').fill('هدف: أرسل عشرة طلبات قبل آخر الشهر. المواعيد ثلاثة.');
  await page.getByRole('button', { name: 'سلّم المهمة' }).click();
  await expect(page).toHaveURL(/proof=sent/);

  const reviewer = await owner.newPage();
  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'مهمة الفصل، خطة في أربعة أسطر' }).first().click();
  await expect(reviewer).toHaveURL(/\/ar\/review\/[0-9a-f-]{36}$/);
  await reviewer.getByLabel('المواعيد الثلاثة في تقويمك').check();
  await reviewer.getByLabel('ملاحظة للمتعلّم').fill('المواعيد ناقصة.');
  await reviewer.getByRole('button', { name: 'أعده' }).click();
  await expect(reviewer).toHaveURL(/done=redo/);

  await page.goto('/ar/lessons/start-05-challenge');
  const card = page.getByTestId('challenge-redo');
  await expect(card.getByText('أعد المهمة')).toBeVisible();
  await expect(card.getByText('المواعيد الثلاثة في تقويمك')).toBeVisible();
  await expect(card.getByRole('link', { name: 'ارجع إلى الدرس' })).toHaveAttribute(
    'href',
    /start-03-calendar-sessions/,
  );
  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: 'test-results/shots/challenge-redo.png',
      fullPage: true,
      animations: 'disabled',
    });
  }

  await page.getByLabel('ملاحظة مع الإثبات').fill('المواعيد في التقويم: الثلاثاء والخميس والسبت.');
  await page.getByRole('button', { name: 'سلّم المهمة' }).click();
  await expect(page).toHaveURL(/proof=sent/);

  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'مهمة الفصل، خطة في أربعة أسطر' }).first().click();
  await expect(reviewer).toHaveURL(/\/ar\/review\/[0-9a-f-]{36}$/);
  await reviewer.getByLabel('ملاحظة للمتعلّم').fill('خطة كاملة.');
  await reviewer.getByRole('button', { name: 'اقبل' }).click();
  await expect(reviewer).toHaveURL(/done=accept/);
  await reviewer.close();

  await page.goto('/ar/lessons/start-05-challenge');
  await expect(page.getByText('نجحت')).toBeVisible();
  await expect(page.getByRole('button', { name: 'سلّم المهمة' })).toHaveCount(0);
  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: 'test-results/shots/challenge-passed.png',
      fullPage: true,
      animations: 'disabled',
    });
  }

  await learner.close();
  await owner.close();
});
