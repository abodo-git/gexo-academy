/**
 * Which doors into the app this deployment offers, in the order they are offered.
 *
 * Google is the primary sign-in. The magic link stays in the code and stays reachable whenever a mail provider is
 * configured, but a deployment with no mail provider does not register it at all, so there is no route to call and
 * nothing on the page to click. A door that cannot open is worse than a door that is not there.
 *
 * The page and the auth configuration read this same function, so the button and the route cannot disagree.
 */
import { signInMailReady } from './mail';

export type SignInMethod = 'google' | 'magic-link';

/** Google OAuth needs a client id and a secret and nothing else: no billing account, no verified domain. */
export function googleSignInReady(env: Record<string, string | undefined> = process.env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

/** The doors, primary first. Empty means this deployment cannot sign anyone in and the page must say so. */
export function signInMethods(env: Record<string, string | undefined> = process.env): SignInMethod[] {
  const methods: SignInMethod[] = [];
  if (googleSignInReady(env)) methods.push('google');
  if (signInMailReady(env)) methods.push('magic-link');
  return methods;
}
