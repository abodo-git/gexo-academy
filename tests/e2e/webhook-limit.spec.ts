import { expect, ownedBy, test } from './fixtures';

/** The webhook is the one endpoint where a stranger's loop costs money, so it is throttled and it refuses.
 *
 *  The body is unsigned on purpose: the limit is checked before the signature, because verifying is work a
 *  stranger should not be able to ask for without end. Sixty a minute from one address is the rule; the sixty-first
 *  is a 429 that writes nothing. */
test('the webhook refuses past its limit instead of doing the work', async ({ page }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const headers = { 'x-forwarded-for': '203.0.113.9', 'content-type': 'application/json' };
  let refused = 0;
  let lastStatus = 0;

  for (let i = 0; i < 61; i += 1) {
    const response = await page.request.post('/api/billing/webhook', {
      headers,
      data: { type: 'payment.succeeded' },
    });
    lastStatus = response.status();
    if (lastStatus === 429) {
      refused += 1;
      expect(response.headers()['retry-after']).toMatch(/^\d+$/);
      break;
    }
    // Before the limit, an unsigned body is refused as unverified - not accepted, and not a 429.
    expect(lastStatus).toBe(400);
  }

  expect(lastStatus).toBe(429);
  expect(refused).toBe(1);

  // A different address is a different window: the throttle is per caller, not per site.
  const other = await page.request.post('/api/billing/webhook', {
    headers: { ...headers, 'x-forwarded-for': '203.0.113.10' },
    data: { type: 'payment.succeeded' },
  });
  expect(other.status()).toBe(400);
});
