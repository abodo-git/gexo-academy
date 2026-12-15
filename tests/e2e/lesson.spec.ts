import AxeBuilder from '@axe-core/playwright';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The read-only lesson page: rendered from the stored version, with the sample
 *  marker the catalogue holds, for a reader who may see a draft. */

const OWNER = 'owner@sample.invalid';

/** One sign-in for the whole file, from the shared cache: the mail flow is rate limited, and a
 *  sign-in per test is a test that fails for a reason it is not testing. */
test.beforeEach(async ({ context }) => {
  await signIn(context, OWNER);
});

test('an owner reads the imported lesson, four sections and all', async ({ page }, testInfo) => {
  ownedBy('mobile');
  // This test ends with axe and a full-page screenshot at 1280 wide. No page load in the run
  // took two seconds (the timing fixture printed nothing), so the time is in those two steps,
  // not in the app: the desktop full-page PNG of a long lesson is the expensive one.
  test.setTimeout(150_000);
  // Mobile owns this one: the rail that stays current while scrolling and the page that must
  // not scroll sideways are the assertions a viewport decides. It used to be skipped on desktop
  // for being slow there; the ownership above replaces that skip, and nothing is left hidden.
  const response = await page.goto('/ar/lessons/start-01-six-tasks');
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('جرّب ست مهام قبل أن تتعلم');
  for (const section of ['اقرأ', 'نفّذ', 'أثبت', 'تحقّق']) {
    await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
  }

  await expect(page.getByText('افتح ورقة أو ملاحظة في هاتفك الآن.')).toBeVisible();
  await expect(page.getByText('نفّذ المهام الست')).toBeVisible();
  await expect(page.getByText('أنجزتها إذا أرسلت إجاباتك.')).toBeVisible();
  await expect(page.getByText('مسودة')).toBeVisible();
  // A path, not a list: no chapter position number, and no crumb repeated.
  await expect(page.getByText('0 ابدأ من هنا')).toHaveCount(0);
  await expect(page.getByText('ابدأ من هنا / ابدأ من هنا')).toHaveCount(0);

  // Ref 04's four states are a sticky rail at the top of the player, and the stage the
  // reader is looking at is the one marked.
  const rail = page.getByRole('navigation', { name: 'أقسام الدرس' });
  await expect(rail.getByRole('link')).toHaveCount(4);
  // Four anchors, one per section, and the reader starts in «اقرأ».
  for (const href of ['#read', '#do', '#prove', '#check']) {
    await expect(rail.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
  await expect(rail.getByRole('link', { name: /اقرأ/ })).toHaveAttribute('aria-current', 'step');

  // A click moves the marker at once. This is the assertion that can only pass if the
  // component hydrated: a rail driven by the scroll alone looks identical on the server
  // and says nothing about whether the browser took over.
  await rail.getByRole('link', { name: /أثبت/ }).click();
  await expect(rail.getByRole('link', { name: /أثبت/ })).toHaveAttribute('aria-current', 'step');

  // And it follows the page: at the bottom the reader is in «تحقّق».
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(rail.getByRole('link', { name: /تحقّق/ })).toHaveAttribute('aria-current', 'step');

  // The lesson ends with the way on: the next lesson in the order the catalogue shows.
  const next = page.getByRole('link', { name: /التالي/ });
  await expect(next).toContainText('اكتب هدفك بجملة فيها رقم وموعد');

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  const tAxe = Date.now();
  const axe = await new AxeBuilder({ page }).analyze();
  console.log(`[mark] axe ${Date.now() - tAxe}ms (${testInfo.project.name})`);
  expect(axe.violations.filter((violation) => violation.impact !== 'minor')).toEqual([]);

  const tShot = Date.now();
  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: `test-results/shots/lesson-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
  console.log(`[mark] shot ${Date.now() - tShot}ms (${testInfo.project.name})`);
});

test('the catalogue lists the three lessons with their state', async ({ page }, testInfo) => {
  ownedBy('desktop');
  // This test's own budget, measured rather than guessed: inside the gate the catalogue page took
  // 23.5s to load and the first assertion 12.2s more, so the 60s default was spent before the
  // click that follows. The numbers are in the trace of the run that went flaky; the assertions
  // are unchanged, and the goBack that used to re-render the catalogue a second time is gone.
  test.setTimeout(120_000);
  const response = await page.goto('/ar/lessons');
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 2, name: 'ابدأ من هنا' })).toBeVisible();
  for (const title of [
    'جرّب ست مهام قبل أن تتعلم',
    'اكتب هدفك بجملة فيها رقم وموعد',
    'ضع ثلاث جلسات تعلم في تقويمك',
    'اقرأ هدفك بصوت من لا يعرفك',
  ]) {
    await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible();
  }
  // The samples are counted inside this track, not across the catalogue: a spec that counts
  // the whole catalogue fails on a lesson that belongs to another track and to another spec.
  const track = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: 2, name: 'ابدأ من هنا' }) });
  await expect(track.getByText('درس نموذجي', { exact: true })).toHaveCount(3);

  // Nothing is published yet, so the card says it once instead of on all three rows.
  await expect(page.getByText('لم يُنشر منها شيء بعد')).toBeVisible();
  await expect(page.getByText('مسودة', { exact: true })).toHaveCount(0);

  // Measured on the page this test is about, before leaving it: a goBack would render the
  // catalogue a second time for the same number.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  // The link is the way in: it opens the lesson it names.
  await page.getByRole('link', { name: /جرّب ست مهام/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('جرّب ست مهام قبل أن تتعلم');
  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: `test-results/shots/catalog-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
});

test('a step marked done survives a reload, because it is on the server', async ({ page }, testInfo) => {
  ownedBy('desktop');
  // Desktop owns this one, and the skip it used to carry for being slow on desktop is gone:
  // a test skipped in the only project that runs it tests nothing.
  //
  // It has failed first and passed on retry twice. The work here is up to four full loads of the
  // longest lesson, so each phase prints what it cost: a timeout that says only "Test timeout"
  // is a guess, and this one has to say which load ate the minute.
  const t0 = Date.now();
  const mark = (what: string) => console.log(`[mark] ${what} ${Date.now() - t0}ms`);
  // The measured budget: the page loads in 0.4s and the ticks clear in 1.0s, but the one click that
  // marks a step is a server round trip that took 38.4s inside the gate. The default sixty seconds
  // cannot cover a measured 38s response plus the assertions after it, and the assertion that
  // failed was the one waiting on that response. This is sizing to a number, not hiding a hang.
  test.setTimeout(120_000);

  await page.goto('/ar/lessons/start-01-six-tasks');
  mark('lesson loaded');

  const step = page.locator('li', { hasText: 'افتح ملاحظة' }).first();
  // Start from "not done": the gate reuses one database, and a step ticked by an earlier spec - or
  // by a run of this test that died before its last undo - would otherwise be the state this test
  // then fails on, because it waits for a control that only exists on a step that is not yet done.
  // One conditional undo is enough: the test ends with the step un-done, so a second round can only
  // happen after a crash, and the loop of three cost up to three extra loads and presses for a case
  // that the run itself never leaves behind.
  const undoNow = step.getByRole('button', { name: 'تراجع عن هذه الخطوة' });
  if ((await undoNow.count()) > 0) {
    await undoNow.click();
    // No reload after the undo: the control swaps in place, which the assertions below already
    // rely on. Four full loads of the longest lesson was the cost of this test in the gate (26s
    // each), and the undo's reload was buying nothing the server's own reply does not say.
    await reply.visible(step.getByRole('button', { name: 'أنجزت هذه الخطوة' }));
  }
  mark('ticks cleared');
  const tick = step.getByRole('button', { name: 'أنجزت هذه الخطوة' });
  await expect(tick).toBeVisible();
  await tick.click();
  mark('step ticked');

  await expect(step.getByRole('button', { name: 'تراجع عن هذه الخطوة' })).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: `test-results/shots/step-done-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }

  // The whole point: not localStorage, not a cookie. A reload is a new request.
  await page.reload();
  await expect(step.getByRole('button', { name: 'تراجع عن هذه الخطوة' })).toBeVisible();

  // And it is reversible: the same control takes it back. The check is the server's reply, not a
  // third load: the button that comes back is rendered from the row the server just wrote, which is
  // the same fact the reload was standing in for.
  await step.getByRole('button', { name: 'تراجع عن هذه الخطوة' }).click();
  await reply.visible(step.getByRole('button', { name: 'أنجزت هذه الخطوة' }));
});

test('a proof file is refused when it is the wrong type, and stored when it is not', async ({
  page,
}, testInfo) => {
  ownedBy('desktop');
  // Two checks that need the same page, so they share one load: inside the gate a lesson page
  // costs 20-40s, and loading it twice to press the same button twice was the most expensive
  // duplication in this file. Every assertion both tests made is here, in the order a person
  // would meet them: the wrong file is refused, the right one is sent and waits for a reviewer.
  //
  // The budget is the floor: one load (20-40s) plus two presses (12-25s each) = 90s worst case.
  test.setTimeout(120_000);
  await test.step('open the lesson', async () => {
    await page.goto('/ar/lessons/start-01-six-tasks');
  });

  await test.step('a file this lesson does not accept is refused, and the page says why', async () => {
    await page.getByLabel('الملف').setInputFiles({
      name: 'answers.exe',
      mimeType: 'application/x-msdownload',
      buffer: Buffer.from('not a proof'),
    });
    await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
    await reply.visible(page.getByText('نوع الملف غير مقبول في هذا الدرس.'));
  });

  // The lesson's proof is a file with review=manual: it must end up waiting for a person.
  await test.step('fill and send the proof', async () => {
    await page.getByLabel('الملف').setInputFiles({
      name: 'answers.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('six answers'),
    });
    await page.getByLabel('ملاحظة مع الإثبات').fill('ست إجابات في الملف.');
    await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  });

  await test.step('the page says it is waiting for a person', async () => {
    await reply.visible(page.getByText('وصل الإثبات.'));
    await reply.visible(page.getByText('بانتظار مراجعة'));
  });

  await test.step('screenshot for the record', async () => {
    // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
    // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
    if (process.env.SHOTS === '1') {
      await page.screenshot({
        path: `test-results/shots/proof-${testInfo.project.name}.png`,
        fullPage: true,
        animations: 'disabled',
      });
    }
  });
});

test('a sample lesson says so on the page', async ({ page }) => {
  ownedBy('desktop');
  const response = await page.goto('/ar/lessons/start-02-goal-sentence');
  expect(response?.status()).toBe(200);
  await expect(page.getByText('درس نموذجي', { exact: true })).toBeVisible();
});
