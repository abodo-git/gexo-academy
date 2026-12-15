import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 7's certificate: finishing a track issues one, and a stranger can check it by its code.
 *
 *  The whole path is exercised because the certificate is issued by the app's own path - an accepted proof on
 *  the track's last challenge - and not by a page that notices later. The learner here is one of the sample
 *  editors, whose name is seeded, so the public page can be asserted against a name a stranger would read.
 */
const LEARNER = 'editor2@sample.invalid';
const OWNER = 'owner@sample.invalid';
const HOLDER = 'Sample Editor Two';

/** A lesson is finished when every step is done and the proof is accepted, so the steps are ticked first. */
async function clickUntilNone(page: import('@playwright/test').Page, name: string): Promise<void> {
  const button = page.getByRole('button', { name });
  for (let remaining = await button.count(); remaining > 0; remaining = await button.count()) {
    await button.first().click();
  }
}

test('a finished track issues a certificate, and its code proves it to a stranger', async ({ browser }) => {
  ownedBy('desktop');

  const learnerContext = await browser.newContext();
  const ownerContext = await browser.newContext();
  await signIn(learnerContext, LEARNER);
  await signIn(ownerContext, OWNER);
  const learner = await learnerContext.newPage();

  try {
    // The learner finishes the chapter's task: the last thing in the only chapter of the track.
    await learner.goto('/ar/lessons/start-05-challenge');
    const submit = learner.getByRole('button', { name: 'سلّم المهمة' });
    if (await submit.count()) {
      await learner
        .getByLabel('ملاحظة مع الإثبات')
        .fill('خطة في أربعة أسطر: الهدف، المواعيد، ما أقيسه، متى أراجع.');
      await submit.click();
      await expect(learner).toHaveURL(/proof=sent/);
    }

    // A person accepts it. The certificate is issued here, not by a screen.
    const reviewer = await ownerContext.newPage();
    await reviewer.goto('/ar/review');
    const row = reviewer.getByRole('link', { name: 'مهمة الفصل، خطة في أربعة أسطر' }).first();
    await reply.visible(row);
    await row.click();
    await expect(reviewer).toHaveURL(/\/ar\/review\/[0-9a-f-]{36}$/);
    await reviewer.getByLabel('ملاحظة للمتعلّم').fill('خطة كاملة.');
    await reviewer.getByRole('button', { name: 'اقبل' }).click();
    await expect(reviewer).toHaveURL(/done=accept/);
    await reviewer.close();

    // Their page holds it, with the code that proves it.
    await learner.goto('/ar/me');
    const certificate = learner.getByTestId('certificate-link').first();
    await reply.visible(certificate);
    const href = await certificate.getAttribute('href');
    const code = href?.split('/').filter(Boolean).at(-1) ?? '';
    expect(code).toMatch(/^[23456789BCDFGHJKMNPQRSTVWXZ]{10}$/);

    // A stranger with the code sees the certificate, and nothing about the person but the name they earned it
    // under: no email, no id, no list of anything else.
    const stranger = await browser.newContext();
    const anonymous = await stranger.newPage();
    try {
      const opened = await anonymous.goto(`/ar/verify/${code}`);
      expect(opened?.status()).toBe(200);
      const card = anonymous.getByTestId('certificate');
      await reply.visible(card);
      await expect(card.getByTestId('certificate-holder')).toHaveText(HOLDER);
      await expect(card.getByTestId('certificate-track')).toHaveText('ابدأ من هنا');
      await expect(card.getByTestId('certificate-serial')).toHaveText(/^GX-\d{4}-\d{6,}$/);
      await expect(card).not.toContainText('@');
      await expect(anonymous.getByText(LEARNER)).toHaveCount(0);

      // A code that was never issued is not a page.
      const madeUp = await anonymous.goto('/ar/verify/23456789BC');
      expect(madeUp?.status()).toBe(404);
      expect((await anonymous.goto('/ar/verify/not-a-code'))?.status()).toBe(404);
    } finally {
      await stranger.close();
    }
  } finally {
    await learnerContext.close();
    await ownerContext.close();
  }
});
