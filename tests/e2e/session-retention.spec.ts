import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The retention rule for `session.ip_address`: the address lives exactly as long as its session row.
 *
 *  The rule is enforced by purging expired session rows, and a purge is only worth having if it deletes *the* row.
 *  So this test names its row: it writes one session row that expired a day ago under an id of its own, proves the row
 *  is there, signs in, and proves that exact id is gone. A count of deletions would pass on any expired row, which is
 *  the reading this test exists to refuse.
 *
 *  It writes the row through `/api/dev/sessions` because a spec cannot reach the database: the gate's Postgres serves
 *  one client at a time and the app holds it. That endpoint is development-only, like `/api/dev/outbox`.
 */
test('a sign-in deletes the expired session rows, and the row this test wrote is one of them', async ({
  browser,
  request,
}) => {
  ownedBy('desktop');

  const id = `gate-expired-${Date.now()}`;
  const seeded = await request.post('/api/dev/sessions', { data: { id } });
  expect(seeded.status()).toBe(200);

  // The seed landed. Without this, "the row is gone" would also pass on a row that was never written.
  const before = (await (await request.get(`/api/dev/sessions?id=${id}`)).json()) as { exists: boolean };
  expect(before.exists, 'the expired session row was not written, so nothing is being tested').toBe(true);

  const learner = await browser.newContext();
  try {
    await signIn(learner, 'retention@sample.invalid');
  } finally {
    await learner.close();
  }

  const after = (await (await request.get(`/api/dev/sessions?id=${id}`)).json()) as { exists: boolean };
  expect(
    after.exists,
    'the expired session row is still there after a sign-in: the purge did not delete it',
  ).toBe(false);
});
