import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 6's third acceptance line: the «أين تعثّر الناس» report names the step readers got stuck on, and
 *  opens the lesson's editor from it.
 *
 *  One rating is enough for this report - unlike the public stars, which need five - because a named step is
 *  a work order for the author, not a verdict on the lesson. The rating goes on zz-qa-fixture, the free
 *  lesson the gate publishes, and the reader is a plain learner.
 */
const LEARNER = 'learner@sample.invalid';
const OWNER = 'owner@sample.invalid';
const SLUG = 'zz-qa-fixture';

test('a reader names a step, and the owner sees it in the report with a link to the editor', async ({
  browser,
}) => {
  ownedBy('desktop');

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();
  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();

  try {
    // The learner rates and names a step, taking the step id from the form the page offers.
    expect((await learnerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(200);
    const form = learnerPage.getByTestId('rating-form');
    await reply.visible(form);
    const stuck = form.getByLabel('أين تعثّرت؟ (اختياري)');
    const stepId = await stuck.locator('option').nth(1).getAttribute('value');
    expect(stepId).toBeTruthy();
    await stuck.selectOption(stepId as string);
    await form.getByLabel('النجوم (١-٥)').selectOption('3');
    await form.getByRole('button', { name: 'أرسل التقييم' }).click();
    await reply.visible(learnerPage.getByTestId('rating-saved'));

    // The owner's report shows that lesson and that step with its count.
    expect((await ownerPage.goto('/ar/admin/insights'))?.status()).toBe(200);
    const row = ownerPage.getByTestId('stuck-row').filter({ hasText: 'درس أسئلة العيّنة' });
    await reply.visible(row);
    await expect(row).toContainText('عدد من تعثّر: 1');

    // The link it offers opens the lesson's editor.
    const opened = await row.getByRole('link', { name: 'افتح المحرّر' }).getAttribute('href');
    // The href the page renders already carries the locale, so it is followed as it is.
    expect(opened).toContain(`/ar/editor/${SLUG}`);
    const editor = await ownerPage.goto(opened as string);
    expect(editor?.status()).toBe(200);

    // A learner cannot read the report at all.
    expect((await learnerPage.goto('/ar/admin/insights'))?.status()).toBe(404);
  } finally {
    await learner.close();
    await owner.close();
  }
});
