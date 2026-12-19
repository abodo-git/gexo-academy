import { describe, expect, it } from 'vitest';
import { auth } from '@/lib/auth';
import { googleSignInReady, signInMethods } from '@/lib/sign-in';

/** Which doors this deployment offers, and the one rule that keeps them honest: a door is offered only when the
 *  route behind it exists. Google is primary; the magic link is offered only where a mail provider can send it.
 *
 *  The linking claim - a person who signs in by link and later by Google keeps one user id - cannot be driven end to
 *  end here: it needs a provider that answers the OAuth callback, and the stub provider is not built. What is
 *  asserted below is the precondition the library's linking branch actually checks, plus the fact that nothing in
 *  this configuration switches linking off.
 */
const mail = {
  MAIL_PROVIDER: 'http',
  MAIL_ENDPOINT: 'https://mail.test/send',
  MAIL_API_KEY: 'k',
  MAIL_FROM: 'no-reply@example.test',
};

describe('which doors are offered', () => {
  it('offers nothing when nothing is configured, so the page says so instead of inviting a dead end', () => {
    expect(signInMethods({ NODE_ENV: 'production' })).toEqual([]);
    expect(googleSignInReady({})).toBe(false);
  });

  it('needs both Google values, not one', () => {
    expect(googleSignInReady({ GOOGLE_CLIENT_ID: 'id' })).toBe(false);
    expect(googleSignInReady({ GOOGLE_CLIENT_SECRET: 'secret' })).toBe(false);
    expect(googleSignInReady({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' })).toBe(true);
  });

  it('puts Google first when both are available, and offers the link alone when Google is unset', () => {
    const both = { ...mail, GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret' };
    expect(signInMethods(both)).toEqual(['google', 'magic-link']);
    expect(signInMethods(mail)).toEqual(['magic-link']);
    expect(
      signInMethods({ NODE_ENV: 'production', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's' }),
    ).toEqual(['google']);
  });

  it('registers the magic link only where mail can leave, and leaves linking at the library default', () => {
    // The gate runs with an outbox, so this process has the plugin; a production process with no mail provider
    // would have an empty plugin list, which `signInMethods` above is what the page reads.
    const plugins = (auth.options.plugins ?? []).map((plugin) => plugin.id);
    expect(plugins).toContain('magic-link');

    // Google is not configured in this process, so no provider is registered and no button can appear.
    expect(auth.options.socialProviders).toBeUndefined();

    // Nothing in this configuration touches linking at all, so the library's defaults are what run: it links a
    // Google sign-in to an existing row when that row's email is verified, and every magic-link user's is (the
    // plugin creates the row with `emailVerified: true` and promotes an unverified one on sign-in).
    expect(Object.hasOwn(auth.options, 'account')).toBe(false);
  });
});
