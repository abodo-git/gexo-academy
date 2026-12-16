import { type APIRequestContext, request as playwrightRequest } from '@playwright/test';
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

/** Sign in with a magic link and hand back the cookie header the verify response set, as `name=value`.
 *
 *  The sign-in is three requests and the link is only in the outbox, so every test that needs a session does this
 *  rather than reaching into the database for one. */
async function signInCookie(request: APIRequestContext, email: string): Promise<string> {
  const asked = await request.post('/api/auth/sign-in/magic-link', {
    data: { email, callbackURL: '/ar' },
  });
  expect(asked.status()).toBeLessThan(400);

  const outbox = (await (await request.get('/api/dev/outbox')).json()) as Outbox;
  const link = outbox.messages.filter((message) => message.to === email).at(-1)?.body ?? '';
  expect(link).toContain('/api/auth/magic-link/verify');

  // Not following the redirect: the cookie is set on the response that verifies the link.
  const verified = await request.get(link, { maxRedirects: 0 });
  const session = verified
    .headersArray()
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .map((header) => header.value)
    .find((value) => value.includes('session_token'));
  expect(session, 'the magic link did not set a session cookie').toBeTruthy();
  return (session ?? '').split(';')[0] ?? '';
}

/** A context that carries one cookie and nothing else, so a test can ask what that exact value still opens. */
async function withCookie(baseURL: string | undefined, cookie: string) {
  // The origin matters: the auth endpoints refuse a state-changing request that does not say where it came from,
  // which is a control worth having and one this test has to satisfy rather than work around.
  return playwrightRequest.newContext({
    baseURL,
    extraHTTPHeaders: { cookie, origin: baseURL ?? '' },
  });
}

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

/** A sign-out has to end the session on the server, not only in the browser that asked for it.
 *
 *  This is the property that bounds everything else about the cookie: a copied cookie is usable until the row behind
 *  it is gone, and a sign-out that only cleared the browser's copy would leave it usable for the full thirty days.
 *  The assertion is made with the same cookie value after the sign-out, in a context of its own, because the jar the
 *  sign-in used has already dropped it and a test that reused the jar would prove nothing.
 *
 *  `docs/state.md` used to carry "session rotation is better-auth's behaviour and is not asserted" here. Read against
 *  this version (1.7.29) that was wrong twice: it is not better-auth's behaviour at all. When a session passes its
 *  update age the library extends `expires_at` on the same row and keeps the token
 *  (`node_modules/better-auth/dist/api/routes/session.mjs`, the `needsRefresh` branch: `updateSession(token, {
 *  expiresAt, updatedAt })`), so there is no new token to assert. What is left to assert is revocation, which is
 *  this test, and the exposure the missing rotation leaves is written down in `docs/audit.md` rather than papered
 *  over with a test of something the library does not do.
 */
test('a sign-out ends the session on the server, and the cookie it was handed stops working', async ({
  request,
  baseURL,
}) => {
  ownedBy('desktop');

  const cookie = await signInCookie(request, 'revoke@sample.invalid');

  const before = await withCookie(baseURL, cookie);
  const signedIn = (await (await before.get('/api/auth/get-session')).json()) as { session?: unknown } | null;
  expect(signedIn?.session, 'the cookie does not authenticate before the sign-out').toBeTruthy();

  const out = await before.post('/api/auth/sign-out', { data: {} });
  expect(out.status()).toBeLessThan(400);
  await before.dispose();

  // The same value, in a fresh context: if the session row survived, this still answers with a session.
  const after = await withCookie(baseURL, cookie);
  const ended = (await (await after.get('/api/auth/get-session')).json()) as { session?: unknown } | null;
  expect(ended?.session ?? null, 'the cookie still authenticates after a sign-out').toBeNull();
  await after.dispose();
});
