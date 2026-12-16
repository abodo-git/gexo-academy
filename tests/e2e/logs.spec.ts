import { expect, ownedBy, test } from './fixtures';

/** A request leaves a structured line behind, and the line says what happened.
 *
 *  Read from the server through `/api/dev/log-tail` rather than from its stdout: a test that parses a log file is
 *  testing the file, and the fields are the thing that matters - a line with no event name or no outcome is prose
 *  with punctuation.
 */
test('a request writes one structured line with the fields a person would search for', async ({ page }) => {
  ownedBy('desktop');

  // The webhook is the path where a missing line costs money: a callback that failed is a lesson nobody got.
  await page.request.post('/api/billing/webhook', {
    headers: { 'x-forwarded-for': '203.0.113.21', 'content-type': 'application/json' },
    data: { type: 'payment.succeeded' },
  });

  const tail = await page.request.get('/api/dev/log-tail');
  expect(tail.status()).toBe(200);
  const body = (await tail.json()) as {
    count: number;
    lines: { ts: string; level: string; event: string; outcome?: string; ms?: number; route?: string }[];
  };
  const line = body.lines.filter((entry) => entry.event === 'webhook.handled').at(-1);
  expect(line, 'the webhook wrote no structured line').toBeTruthy();
  expect(line?.level).toMatch(/^(info|warn|error)$/);
  expect(line?.route).toBe('/api/billing/webhook');
  expect(typeof line?.ms).toBe('number');
  expect(line?.outcome).toBeTruthy();
  // A timestamp a machine can sort: ISO, not a locale string.
  expect(Number.isNaN(Date.parse(line?.ts ?? ''))).toBe(false);
});
