import { type APIRequestContext, type BrowserContext, expect, test } from '@playwright/test';

/** The loop end to end, in one test: sign-in, a lesson, its steps, a proof, a person
 *  checking it, and on to the next lesson.
 *
 *  The person doing the lesson is an editor, because policy lets only content editors
 *  read a draft and nothing is published yet. That is the one leg this test does not
 *  prove - a visitor with no role, who sees an empty catalogue until phase 3 publishes
 *  something - and it is asserted where it can be: the anonymous catalogue.
 *
 *  Written as one test on purpose. Each half has passed on its own for a while; the loop
 *  is the thing that had never been walked in one go. */

const OWNER = 'owner@sample.invalid';
const EDITOR = 'editor@sample.invalid';

async function lastLink(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.get('/api/dev/outbox');
  const body = (await response.json()) as { messages: { to: string; body: string }[] };
  return body.messages.filter((message) => message.to === email).at(-1)?.body ?? '';
}

async function signIn(context: BrowserContext, email: string): Promise<void> {
  const page = await context.newPage();
  const before = await lastLink(context.request, email);
  await page.goto('/ar/login');
  await page.getByLabel('بريدك').fill(email);
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();
  await expect(page).toHaveURL(/sent=1/);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const link = await lastLink(context.request, email);
    if (link && link !== before && link.includes('/api/auth/magic-link/verify')) {
      await page.goto(link);
      await expect(page).toHaveURL(/\/ar$/);
      await page.close();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`no magic-link message arrived for ${email}`);
}

/** Click one button of this name until none are left, waiting for the count to fall
 *  rather than trusting a read taken mid-render. */
async function clickUntilNone(page: import('@playwright/test').Page, name: string): Promise<void> {
  for (let guard = 0; guard < 12; guard += 1) {
    const button = page.getByRole('button', { name });
    const before = await button.count();
    if (before === 0) return;
    await button.first().click();
    await expect(button).toHaveCount(before - 1);
  }
}

test('a visitor gets 404 from my page, because there is nothing of theirs to show', async ({ request }) => {
  const response = await request.get('/ar/me');
  expect(response.status()).toBe(404);
});

test('sign in, do a lesson, prove it, have it checked, and walk on to the next', async ({ browser }) => {
  const learner = await browser.newContext();
  const reviewerContext = await browser.newContext();
  await signIn(learner, EDITOR);
  await signIn(reviewerContext, OWNER);

  const page = await learner.newPage();
  await page.goto('/ar/lessons/start-02-goal-sentence');
  await clickUntilNone(page, 'تراجع عن هذه الخطوة');
  await clickUntilNone(page, 'أنجزت هذه الخطوة');
  await page.getByLabel('ملاحظة مع الإثبات').fill('أرسل عشرة طلبات عمل قبل آخر الشهر.');
  await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  await expect(page).toHaveURL(/proof=sent/);
  await expect(page.getByText('بانتظار مراجعة')).toBeVisible();
  await expect(page.getByText('اكتمل الدرس')).toHaveCount(0);

  // A person checks the proof. The click opens the proof, and the test waits for that
  // before touching the form: the queue link is a client navigation.
  const reviewer = await reviewerContext.newPage();
  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'اكتب هدفك بجملة فيها رقم وموعد' }).first().click();
  await expect(reviewer).toHaveURL(/\/ar\/review\/[0-9a-f-]{36}$/);
  await expect(reviewer.getByText(EDITOR)).toBeVisible();

  // The reviewer names the criterion that is missing instead of writing free text.
  const criterion = 'فيها موعد بتاريخ';
  await reviewer.getByLabel(criterion).check();
  await reviewer.getByLabel('ملاحظة للمتعلّم').fill('الموعد ناقص.');
  await reviewer.getByRole('button', { name: 'أعده' }).click();
  await expect(reviewer).toHaveURL(/done=redo/);

  // The learner reads what is missing by name, and where it can be fixed - or is told
  // there is nowhere yet, which is the honest answer while one lesson teaches the skill.
  await page.goto('/ar/lessons/start-02-goal-sentence');
  const missing = page.getByTestId('missing-criteria');
  await expect(missing.getByText('ما ينقص')).toBeVisible();
  await expect(missing.getByText(criterion)).toBeVisible();
  // Another lesson now teaches the same skill, so the refusal points at it instead of
  // saying there is nowhere to go: the sentence and the link are the two branches, and
  // this asserts the transition rather than the existence of a string.
  await expect(missing.getByText('دروس تعالج المهارة نفسها')).toBeVisible();
  await expect(missing.getByText('لا درس آخر في الأكاديمية يعالج هذا بعد.')).toHaveCount(0);
  await expect(missing.getByRole('link', { name: 'اقرأ هدفك بصوت من لا يعرفك' })).toBeVisible();

  // Fixed, sent again, and this time accepted.
  await page.getByLabel('ملاحظة مع الإثبات').fill('أرسل عشرة طلبات عمل قبل آخر الشهر.');
  await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  await expect(page).toHaveURL(/proof=sent/);

  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'اكتب هدفك بجملة فيها رقم وموعد' }).first().click();
  await expect(reviewer).toHaveURL(/\/ar\/review\/[0-9a-f-]{36}$/);
  await reviewer.getByLabel('ملاحظة للمتعلّم').fill('جملة فيها فعل ورقم وموعد.');
  await reviewer.getByRole('button', { name: 'اقبل' }).click();
  await expect(reviewer).toHaveURL(/done=accept/);
  await reviewer.close();

  // The lesson is finished, and it offers the way on.
  await page.goto('/ar/lessons/start-02-goal-sentence');
  await expect(page.getByText('مقبول')).toBeVisible();
  await expect(page.getByText('اكتمل الدرس')).toBeVisible();

  // لوحتي gathers the three facts: what is open, how far, what was sent.
  await page.goto('/ar/me');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('لوحتي');
  // Arabic-Indic digits, like the dates on the same page: one numbering system per page.
  await expect(page.getByText('أكملت ١ من ٤.')).toBeVisible();
  await expect(page.getByText('مقبول')).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/me-page.png', fullPage: true });

  await page.goto('/ar/lessons/start-02-goal-sentence');
  await page.getByRole('link', { name: /التالي/ }).click();
  await expect(page).toHaveURL(/start-03-calendar-sessions/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ضع ثلاث جلسات تعلم في تقويمك');
  await page.screenshot({ path: 'test-results/shots/chain-next-lesson.png', fullPage: true });

  await learner.close();
  await reviewerContext.close();
});
