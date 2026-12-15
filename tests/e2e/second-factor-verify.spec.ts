import { FIXTURE_TOTP_EMAILS, FIXTURE_TOTP_SECRET } from '../../scripts/fixture-second-factor';
import { totpAt } from '../../src/modules/auth/totp';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The second step of a sign-in: an enrolled account's session proves nothing until a code is given on it.
 *
 *  The person here is seeded as enrolled with a secret the gate knows, so the screen a real account meets is the
 *  screen this spec meets. Two sessions, because the rule is per session: the first proves itself, and the second
 *  is offered the same code to prove that a spent code is refused rather than accepted twice.
 */
// Named from the fixture list rather than typed: a secret that exists is only useful with the person who has it.
const ADMIN = FIXTURE_TOTP_EMAILS[1];

test('an enrolled account is held until it gives a code, and the code works once', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const first = await browser.newContext();
  await signIn(first, ADMIN, { prove: false });
  const page = await first.newPage();
  const code = totpAt(FIXTURE_TOTP_SECRET, Date.now());

  try {
    // Held: the account page says the sign-in has not given a code, and a privileged page does not answer.
    await page.goto('/ar/account');
    await reply.visible(page.getByTestId('second-factor-verify-pending'));
    expect((await page.goto('/ar/admin/audit'))?.status()).toBe(404);

    // A wrong code changes nothing.
    await page.goto('/ar/account/second-factor/verify');
    await page.getByTestId('second-factor-verify-code').fill('000000');
    await page.getByTestId('second-factor-verify-submit').click();
    await reply.visible(page.getByTestId('second-factor-verify-refused'));
    expect((await page.goto('/ar/admin/audit'))?.status()).toBe(404);

    // The right one proves this session, and the privileged page opens.
    await page.goto('/ar/account/second-factor/verify');
    await page.getByTestId('second-factor-verify-code').fill(code);
    await page.getByTestId('second-factor-verify-submit').click();
    await reply.url(page, /\/ar$/);
    expect((await page.goto('/ar/admin/audit'))?.status()).toBe(200);

    // The same code, on a session that has proved nothing: refused, because it was already spent.
    const second = await browser.newContext();
    await signIn(second, ADMIN, { prove: false, tag: ':second' });
    const other = await second.newPage();
    await other.goto('/ar/account/second-factor/verify');
    await other.getByTestId('second-factor-verify-code').fill(code);
    await other.getByTestId('second-factor-verify-submit').click();
    await reply.visible(other.getByTestId('second-factor-verify-refused'));
    expect((await other.goto('/ar/admin/audit'))?.status()).toBe(404);
    await second.close();
  } finally {
    await first.close();
  }
});
