import { createHmac } from 'node:crypto';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Enrolment: the way out of the held state, proven with a real code.
 *
 *  The admin the seed leaves unenrolled is held (no privileged role) and the account page says why. This spec walks
 *  the exit: start enrolment, read the secret out of the otpauth uri, compute the code the way an authenticator app
 *  would, confirm, and then reach a page that only a privileged role can open. Without this flow the held state is
 *  a lockout, which is why it has to exist before anything is deployed.
 */
// Its own person, not the one the held spec uses: this spec ends with the account enrolled, and a shared person
// would disarm the held spec the moment both ran in the same gate.
const ADMIN = 'admin-enrolling@sample.invalid';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function secretFrom(uri: string): string {
  const secret = new URL(uri).searchParams.get('secret');
  if (!secret) throw new Error('the uri carries no secret');
  return secret;
}

/** RFC 6238, the six digits an authenticator app would show right now. */
function totp(secret: string, at = Date.now()): string {
  const key = Buffer.from(
    secret
      .toUpperCase()
      .replace(/=+$/, '')
      .split('')
      .map((character) => BASE32.indexOf(character).toString(2).padStart(5, '0'))
      .join('')
      .match(/.{8}/g)
      ?.map((byte) => Number.parseInt(byte, 2)) ?? [],
  );
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(at / 1000 / 30), 4);
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

test('an unenrolled admin enrols with a real code, and the privileged pages open', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, ADMIN);
  const page = await context.newPage();

  try {
    // Held: the account page says why, and the privileged page does not answer.
    await page.goto('/ar/account');
    await reply.visible(page.getByTestId('second-factor-held'));
    expect((await page.goto('/ar/admin/audit'))?.status()).toBe(404);

    // Start enrolment: the plugin mints a secret and answers with the uri and the backup codes.
    await page.goto('/ar/account/second-factor');
    await page.getByTestId('second-factor-start').click();
    await reply.url(page, /step=confirm/);
    const uri = (await page.getByTestId('second-factor-uri').textContent()) ?? '';
    expect(uri).toContain('otpauth://totp/');
    await expect(page.getByTestId('second-factor-codes').locator('li')).toHaveCount(10);

    // A wrong code changes nothing.
    await page.getByTestId('second-factor-code').fill('000000');
    await page.getByTestId('second-factor-confirm').click();
    await reply.visible(page.getByTestId('second-factor-refused'));

    // The right one enrols the account, and the held state ends.
    await page.getByTestId('second-factor-code').fill(totp(secretFrom(uri)));
    await page.getByTestId('second-factor-confirm').click();
    await reply.url(page, /enrolled=1/);
    await page.goto('/ar/account');
    await expect(page.getByTestId('second-factor-held')).toHaveCount(0);

    // The capability the role carries is back.
    expect((await page.goto('/ar/admin/audit'))?.status()).toBe(200);
  } finally {
    await context.close();
  }
});
