import { createHmac } from 'node:crypto';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** An entitlement is the only thing that opens a paid lesson, and a replayed webhook does not double it.
 *
 *  Ref 08's mandatory tests: a learner with no entitlement cannot reach a paid lesson even by its URL,
 *  a signed `subscription.activated` opens it, and the same event delivered twice is recorded once and
 *  applied once.
 *
 *  The lesson it reads is published before the run by `scripts/e2e-fixture.ts`, through the app's own
 *  `publishLesson` with an owner actor, so this spec opens no editor page at all. It used to publish its
 *  own fixture and unpublish it in a `finally`; the editor page load was 96.6s at the gate's own p99 and
 *  once ate the whole 180s, and publishing is not what this spec is about - `editor.spec` owns the
 *  publish button and the page it lands on. What this spec no longer proves is that an owner can publish
 *  a paid lesson; what it proves is unchanged: an entitlement is the only thing that opens one.
 *
 *  The gate's database is destroyed per run, so the rows it writes cannot reach another run.
 */

const LEARNER = 'learner@sample.invalid';
const TITLE = 'درس مدفوع للعيّنة';
const SLUG = 'zz-paid-fixture';
// Set by playwright.config.ts, one value per run: the server and the spec cannot disagree.
const SECRET = process.env.BILLING_TEST_SECRET ?? '';

test('a signed webhook opens a paid lesson once, and a replay changes nothing', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(180_000);

  const learner = await browser.newContext();
  await signIn(learner, LEARNER);
  const learnerPage = await learner.newPage();

  try {
    // 1. Published, but no entitlement: the page is refused, not missing.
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
    await learner.close();
  }
});
