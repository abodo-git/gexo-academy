/**
 * A link to a stored image that expires, because the key alone should not be enough.
 *
 * `/api/assets/[key]` used to serve any image to anyone who knew its key. A key is not a secret - it is written in a
 * lesson's blocks, typed by an author, and printed in the editor - so "anyone with the key" meant "anyone who has
 * seen the page". This signs the key and an expiry with the app's own secret, and the route refuses anything else.
 *
 * Two lifetimes, because two readers: a page a person is reading gets a day, and an `og:image` a crawler may fetch
 * later gets thirty days. A crawler that arrives after a day is not a crawler reading a page, it is a cache.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '@/lib/env';

/** For an image on a page a person is reading. A day is longer than any reading session and short enough to matter. */
export const ASSET_TTL_SECONDS = 24 * 60 * 60;
/** For an `og:image`, which a crawler fetches on its own schedule after the page was served. */
export const POSTER_TTL_SECONDS = 30 * 24 * 60 * 60;

export type SignatureVerdict = 'ok' | 'missing' | 'expired' | 'bad-signature';

function sign(key: string, exp: number): string {
  return createHmac('sha256', env.BETTER_AUTH_SECRET).update(`${key}\n${exp}`).digest('base64url');
}

/** The URL an `<img>` or an `og:image` should carry. */
export function signedAssetUrl(key: string, ttlSeconds: number = ASSET_TTL_SECONDS): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return `/api/assets/${encodeURIComponent(key)}?exp=${exp}&sig=${sign(key, exp)}`;
}

/** What a request's `exp` and `sig` amount to, in the order that matters: signed first, then still valid. */
export function assetSignatureVerdict(
  key: string,
  exp: string | null,
  sig: string | null,
  now = Date.now(),
): SignatureVerdict {
  if (!exp || !sig) return 'missing';
  const expiry = Number(exp);
  if (!Number.isFinite(expiry)) return 'bad-signature';
  const given = Buffer.from(sig, 'utf8');
  const want = Buffer.from(sign(key, expiry), 'utf8');
  // Length first: timingSafeEqual throws on a length mismatch, and a thrown error here would be a 500 on a forged link.
  if (given.length !== want.length || !timingSafeEqual(given, want)) return 'bad-signature';
  if (expiry * 1000 <= now) return 'expired';
  return 'ok';
}
