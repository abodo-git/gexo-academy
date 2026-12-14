/**
 * One magic link per person per project.
 *
 * Every spec used to sign in by asking for a magic link, waiting for it in the outbox, and
 * following it - once per actor per test. A gate of fifty-four tests therefore asked for
 * thirty-six links, each one a full page load plus a mail round trip, all on one database
 * connection. Under that load a test that takes five seconds alone timed out at ninety, and
 * the timeout read like a broken rule instead of like a queue.
 *
 * So a person signs in once per project, and the state is kept: the next context for the
 * same person starts from the cookies the first one earned. `tests/e2e/*.spec.ts` imports
 * `signIn` from here instead of keeping a copy.
 *
 * The number of links asked for is appended to `/tmp/e2e-magic-links.log`, one line each,
 * because "it should be fewer" is not a measurement.
 */
import { appendFileSync } from 'node:fs';
import { type BrowserContext, expect, test } from '@playwright/test';

type State = Awaited<ReturnType<BrowserContext['storageState']>>;

const cache = new Map<string, State>();
/** Which cached sessions have already been proved to work. The probe is worth its cost once
 *  per person per project, not once per use: ten page loads were five minutes of the gate. */
const verified = new Set<string>();

/** Where the count lands, and how to read it: `wc -l /tmp/e2e-magic-links.log`. */
export const MAGIC_LINK_LOG = '/tmp/e2e-magic-links.log';

function key(email: string): string {
  // The project is part of the key: the two viewports run in separate browser instances, and a
  // cookie from one is not a session the other can use.
  return `${test.info().project.name}:${email}`;
}

async function lastLink(request: BrowserContext['request'], email: string): Promise<string> {
  const response = await request.get('/api/dev/outbox');
  const body = (await response.json()) as { messages: { to: string; body: string }[] };
  return body.messages.filter((m) => m.to === email).at(-1)?.body ?? '';
}

export async function signIn(context: BrowserContext, email: string): Promise<void> {
  const cached = cache.get(key(email));
  if (cached && verified.has(key(email))) {
    await context.addCookies(cached.cookies);
    return;
  }
  if (cached) {
    // A cached session is verified, not assumed: a cookie that does not take leaves the page
    // signed out, and a spec then fails somewhere unrelated - the reviewer's queue is empty
    // because the reviewer was never signed in. If the probe says signed out, ask for a new
    // link and replace the cache.
    await context.addCookies(cached.cookies);
    const probe = await context.newPage();
    await probe.goto('/ar');
    const signedIn = await probe.getByRole('button', { name: 'خروج' }).count();
    await probe.close();
    if (signedIn > 0) {
      verified.add(key(email));
      return;
    }
    cache.delete(key(email));
  }

  appendFileSync(MAGIC_LINK_LOG, `${key(email)}\n`);

  const page = await context.newPage();
  const before = await lastLink(context.request, email);
  await page.goto('/ar/login');
  await page.getByLabel('بريدك').fill(email);
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();
  await expect(page).toHaveURL(/sent=1/, { timeout: 30_000 });
  for (let i = 0; i < 60; i += 1) {
    const link = await lastLink(context.request, email);
    if (link && link !== before && link.includes('/api/auth/magic-link/verify')) {
      await page.goto(link);
      await expect(page).toHaveURL(/\/ar$/, { timeout: 30_000 });
      await page.close();
      cache.set(key(email), await context.storageState());
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no magic-link message arrived for ${email}`);
}
