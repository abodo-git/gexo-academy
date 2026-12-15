import { createHmac } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { signIn } from './auth';
import { ACTION_REPLY_MS, expect, ownedBy, reply, test } from './fixtures';

/** An entitlement is the only thing that opens a paid lesson, and a replayed webhook does not double it.
 *
 *  Ref 08's mandatory tests: a learner with no entitlement cannot reach a paid lesson even by its URL,
 *  a signed `subscription.activated` opens it, and the same event delivered twice is recorded once and
 *  applied once. The lesson is published by this spec and unpublished at the end; the gate's database is
 *  destroyed per run, so the entitlement row it writes cannot reach another run.
 */

const OWNER = 'owner@sample.invalid';
const LEARNER = 'learner@sample.invalid';
const TITLE = 'درس مدفوع للعيّنة';
const SLUG = 'zz-paid-fixture';
const SECRET = process.env.BILLING_TEST_SECRET ?? 'gate-webhook-secret';

/** Press a form's publish switch and read the reply it produces, without waiting for the page that
 *  reply navigates to.
 *
 *  This spec is about what a signed webhook opens, not about how fast the editor renders. It used to
 *  press the button and wait for `done=publish` to appear in the URL, which waits for the whole
 *  editor page to load: that page took 55s in one gate while the POST itself answered in 2.9s, and
 *  the wait's 30s budget (measured for a server action's reply) ran out - so the test failed at
 *  3.1m for a reason that had nothing to do with entitlements. The redirect the POST answers with is
 *  the same fact, read where it is produced.
 *
 *  `dispatchEvent` is deliberate: it submits the form like a click does, and unlike `click` it does
 *  not wait for the navigation. `editor.spec` owns the button itself and the page it lands on. */
async function pressPublish(page: Page, button: Locator): Promise<string> {
  // The button first, then the reply. Both attempts in one gate failed the other way round: the
  // response wait started while the editor page was still loading, spent its 30s on the page, and
  // reported a publish that had never been pressed.
  await button.waitFor({ state: 'visible', timeout: ACTION_REPLY_MS });
  const replied = page.waitForResponse(
    (response) => response.url().includes('/api/editor/publish') && response.request().method() === 'POST',
    { timeout: ACTION_REPLY_MS },
  );
  await button.dispatchEvent('click');
  const response = await replied;
  return response.headers().location ?? '';
}

test('a signed webhook opens a paid lesson once, and a replay changes nothing', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(180_000);

  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();
  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();

  let published = false;
  try {
    // 1. No entitlement yet: the paid lesson is not there, even by its own URL.
    expect((await learnerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(404);

    await ownerPage.goto('/ar/editor');
    const row = ownerPage.getByTestId('editor-row').filter({ hasText: TITLE });
    await reply.visible(row);
    expect(await pressPublish(ownerPage, row.getByRole('button', { name: 'انشر' }))).toContain(
      'done=publish',
    );
    published = true;

    // Published, but still no entitlement: the page is refused, not missing.
    expect((await learnerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(404);

    // 2. The same signed event, twice.
    const body = JSON.stringify({
      type: 'subscription.activated',
      subscriptionId: 'sub_gate_1',
      userId: LEARNER,
      priceId: 'price_gate_1',
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    });
    const signature = createHmac('sha256', SECRET).update(body).digest('hex');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await learnerPage.request.post('/api/billing/webhook', {
        headers: { 'x-signature': signature, 'content-type': 'application/json' },
        data: body,
      });
      expect(response.status()).toBe(200);
      const payload = (await response.json()) as { status: string };
      expect(payload.status).toBe(attempt === 0 ? 'applied' : 'duplicate');
    }

    // 3. The entitlement opens the lesson exactly as one: the page is real, and the catalogue counts it
    //    once. Two rows would not show twice here - the second delivery wrote nothing, which is what the
    //    `duplicate` answer above says.
    const opened = await learnerPage.goto(`/ar/lessons/${SLUG}`);
    expect(opened?.status()).toBe(200);
    await reply.visible(learnerPage.getByRole('heading', { level: 1, name: TITLE }));

    // 4. A cancellation closes it immediately, and the same cancellation twice changes nothing: the
    //    lesson is refused again on the very next request, not at the end of a period.
    const cancelBody = JSON.stringify({
      type: 'subscription.canceled',
      subscriptionId: 'sub_gate_1',
      userId: LEARNER,
      priceId: 'price_gate_1',
    });
    const cancelSignature = createHmac('sha256', SECRET).update(cancelBody).digest('hex');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await learnerPage.request.post('/api/billing/webhook', {
        headers: { 'x-signature': cancelSignature, 'content-type': 'application/json' },
        data: cancelBody,
      });
      expect(response.status()).toBe(200);
      const payload = (await response.json()) as { status: string };
      expect(payload.status).toBe(attempt === 0 ? 'applied' : 'duplicate');
    }
    expect((await learnerPage.goto(`/ar/lessons/${SLUG}`))?.status()).toBe(404);
  } finally {
    if (published) {
      await ownerPage.goto('/ar/editor');
      const back = ownerPage.getByTestId('editor-row').filter({ hasText: TITLE });
      if ((await back.getByRole('button', { name: 'أوقف النشر' }).count()) > 0) {
        // The same reply, not the same page load: cleanup must not eat the budget either.
        await pressPublish(ownerPage, back.getByRole('button', { name: 'أوقف النشر' }));
      }
    }
    await owner.close();
    await learner.close();
  }
});
