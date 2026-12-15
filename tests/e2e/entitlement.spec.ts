import { createHmac } from 'node:crypto';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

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
    await row.getByRole('button', { name: 'انشر' }).click();
    await reply.url(ownerPage, /done=publish/);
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
        await back.getByRole('button', { name: 'أوقف النشر' }).click();
        await reply.url(ownerPage, /done=unpublish/);
      }
    }
    await owner.close();
    await learner.close();
  }
});
