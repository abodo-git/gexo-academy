import { expect, ownedBy, test } from './fixtures';

/** The session cookie's flags, asserted rather than trusted to a library default.
 *
 *  `docs/audit.md` carried this as "library default, not asserted" until now, and a default is a thing that changes
 *  with a version: the cookie is what stands between a stranger's page and a person's account, and `HttpOnly` is the
 *  flag that keeps a script from reading it.
 *
 *  `Secure` is the one flag the gate cannot see as it will be in production: the suite runs over http on 127.0.0.1,
 *  and a browser will not keep a `Secure` cookie from an http origin. So the assertion is that the flag follows the
 *  scheme - absent here, present whenever the deployment is https - and the deployment requirement is written down
 *  beside it rather than assumed.
 */
const EMAIL = 'cookie@sample.invalid';

interface Outbox {
  readonly messages: { to: string; body: string }[];
}

test('the session cookie is HttpOnly and SameSite=Lax, and Secure follows the scheme', async ({
  request,
  baseURL,
}) => {
  ownedBy('desktop');

  const asked = await request.post('/api/auth/sign-in/magic-link', {
    data: { email: EMAIL, callbackURL: '/ar' },
  });
  expect(asked.status()).toBeLessThan(400);

  const outbox = (await (await request.get('/api/dev/outbox')).json()) as Outbox;
  const link = outbox.messages.filter((message) => message.to === EMAIL).at(-1)?.body ?? '';
  expect(link).toContain('/api/auth/magic-link/verify');

  // Not following the redirect: the cookie is set on the response that verifies the link, and that response is the
  // only place the flags can be read.
  const verified = await request.get(link, { maxRedirects: 0 });
  const cookies = verified.headersArray().filter((header) => header.name.toLowerCase() === 'set-cookie');
  const session = cookies.map((header) => header.value).find((value) => value.includes('session_token'));
  expect(session, 'the magic link did not set a session cookie').toBeTruthy();

  const cookie = session ?? '';
  expect(cookie).toContain('HttpOnly');
  expect(cookie).toMatch(/SameSite=Lax/i);
  expect(cookie).toMatch(/Path=\//i);

  // The deployment is https and this assertion becomes a demand the moment it is: the suite runs on http, where a
  // Secure cookie would be dropped by the browser before any test could read it.
  const https = (baseURL ?? '').startsWith('https:');
  expect(/;\s*Secure/i.test(cookie), `Secure should ${https ? '' : 'not '}be set for ${baseURL}`).toBe(https);
});
