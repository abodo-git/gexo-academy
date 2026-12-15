/**
 * One magic link per person per project, asked for and spent over HTTP.
 *
 * Every spec used to sign in by asking for a magic link, waiting for it in the outbox, and
 * following it in the browser - once per actor per test. A gate of fifty-four tests therefore
 * asked for thirty-six links, each one a full page load plus a mail round trip, all on one
 * database connection. Under that load a test that takes five seconds alone timed out at ninety,
 * and the timeout read like a broken rule instead of like a queue.
 *
 * The session is now kept, and the flow that earns it is HTTP only: no browser tab, no page load,
 * nothing to poll. Two measurements made this the fix rather than a bigger budget.
 *
 * 1. The cost was navigations, not the sign-in. In the gate's own log a navigation took 20-40s
 *    while the server answered the same request in under 2s, and a cold sign-in was five
 *    navigations. `entitlement.spec` paid that inside its own 180s budget on top of publishing a
 *    lesson, and flaked at 3.1m with the browser failing to open a tab - the failure was where the
 *    clock ran out, not where the fault was.
 * 2. There was nothing to poll for. The magic-link plugin writes the outbox entry before the
 *    request returns, so the old loop (sixty tries, 100ms apart) was a wait that could pass on a
 *    link from an earlier sign-in and could give up on a mail that had already been sent.
 *
 * The number of links asked for is appended to `/tmp/e2e-magic-links.log`, one line each, because
 * "it should be fewer" is not a measurement. `tests/e2e/auth.spec.ts` still signs in through the
 * login form and the verify link in a real browser: that is the flow under test there, and it is
 * the only place the UI path needs to run.
 */
import { appendFileSync } from 'node:fs';
import { type BrowserContext, test } from '@playwright/test';
import { FIXTURE_TOTP_EMAILS, FIXTURE_TOTP_SECRET } from '../../scripts/fixture-second-factor';
import { totpAt } from '../../src/modules/auth/totp';

type State = Awaited<ReturnType<BrowserContext['storageState']>>;

const cache = new Map<string, State>();

/** Where the count lands, and how to read it: `wc -l /tmp/e2e-magic-links.log`. */
export const MAGIC_LINK_LOG = '/tmp/e2e-magic-links.log';

function key(email: string, tag = ''): string {
  // The project is part of the key: the two viewports run in separate browser instances, and a
  // cookie from one is not a session the other can use. The tag separates two kinds of session for one person -
  // proved and unproved - because they are not interchangeable.
  return `${test.info().project.name}:${email}${tag}`;
}

/** The verify step, for a seeded person whose secret the gate knows.
 *
 *  A fresh sign-in has proved nothing, so a spec that only signs in would be held at the verify page and would fail
 *  somewhere unrelated. This gives the code the way a person would, over HTTP.
 *
 *  The second attempt uses the next window's code: a code is spent once it is accepted, so two sign-ins inside the
 *  same thirty seconds cannot both use the same one. If even that is taken, it waits for the window to turn. */
async function proveSecondFactor(context: BrowserContext, email: string): Promise<void> {
  if (!(FIXTURE_TOTP_EMAILS as readonly string[]).includes(email)) return;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (attempt === 2) {
      // Wait out the window rather than guess again: this is the only place the gate ever waits on a clock, and it
      // happens when one person signs in twice inside thirty seconds.
      await new Promise((resolve) => setTimeout(resolve, 30_500 - (Date.now() % 30_000)));
    }
    const ahead = attempt % 2 === 1 ? 30_000 : 0;
    const response = await context.request.post('/api/account/second-factor/verify', {
      form: { locale: 'ar', code: totpAt(FIXTURE_TOTP_SECRET, Date.now() + ahead) },
      maxRedirects: 0,
    });
    const location = response.headers().location ?? '';
    if (!location.includes('refused=')) return;
  }
  throw new Error(`the second factor was refused four times for ${email}`);
}

/** Does the session endpoint answer with a session? This is the same fact the header's sign-out
 *  button shows, read from the server that owns it instead of from a rendered page. */
async function hasSession(context: BrowserContext): Promise<boolean> {
  const response = await context.request.get('/api/auth/get-session');
  if (!response.ok()) return false;
  const body = (await response.json()) as { session?: unknown } | null;
  return Boolean(body?.session);
}

async function lastLink(context: BrowserContext, email: string): Promise<string> {
  const response = await context.request.get('/api/dev/outbox');
  const body = (await response.json()) as { messages: { to: string; body: string }[] };
  return body.messages.filter((m) => m.to === email).at(-1)?.body ?? '';
}

export async function signIn(
  context: BrowserContext,
  email: string,
  options: { readonly prove?: boolean; readonly tag?: string } = {},
): Promise<void> {
  const prove = options.prove ?? true;
  const cacheKey = key(email, `${options.tag ?? ''}${prove ? '' : ':unproved'}`);
  const cached = cache.get(cacheKey);
  if (cached) {
    await context.addCookies(cached.cookies);
    // A cached session is verified, not assumed: a cookie that does not take leaves the page
    // signed out, and a spec then fails somewhere unrelated - the reviewer's queue is empty
    // because the reviewer was never signed in.
    if (await hasSession(context)) return;
    cache.delete(cacheKey);
  }

  appendFileSync(MAGIC_LINK_LOG, `${cacheKey}\n`);

  const asked = await context.request.post('/api/auth/sign-in/magic-link', {
    data: { email, callbackURL: '/ar' },
  });
  if (!asked.ok()) throw new Error(`magic-link request refused for ${email}: ${asked.status()}`);

  const link = await lastLink(context, email);
  if (!link.includes('/api/auth/magic-link/verify')) {
    throw new Error(`no magic-link message for ${email} after a request that was accepted`);
  }

  // The verify route answers with a redirect and the session cookie. Not following the redirect
  // keeps this one request: what the browser would render next is the site, not the sign-in.
  const verified = await context.request.get(link, { maxRedirects: 0 });
  if (verified.status() >= 400) throw new Error(`magic link refused for ${email}: ${verified.status()}`);

  if (!(await hasSession(context))) {
    throw new Error(`the magic link for ${email} did not leave a session behind`);
  }
  if (prove) await proveSecondFactor(context, email);
  cache.set(cacheKey, await context.storageState());
}
