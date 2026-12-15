/**
 * The content policy, with a nonce per request.
 *
 * A policy without a nonce is `'unsafe-inline'` wearing a comment: it reads like protection and allows the thing it
 * was meant to stop. So the nonce is generated here, handed to the app on a request header, and the app's own
 * scripts carry it - which is how Next picks it up from the policy on the request.
 *
 * What the policy says, and why each part:
 * - `script-src 'self' 'nonce-…' 'strict-dynamic'`: our scripts and the ones we generated, and a script loaded by
 *   one of those is trusted the way it was. No `unsafe-inline`, so an injected `<script>` runs nothing.
 * - `style-src 'self' 'unsafe-inline'`: inline `style` attributes are how React writes a progress bar's width.
 *   Allowing them costs little; a nonce cannot cover an attribute.
 * - `frame-src` names the embed allowlist, because a lesson's `embed-sim` block is the one place a third party is
 *   loaded, and `frame-ancestors 'self'` keeps the site out of someone else's frame.
 * - `object-src 'none'`, `base-uri 'self'`: nothing we use, and each one closes a trick.
 * - `form-action` is **absent on purpose, and measured**: with it set to `'self'`, the plan button's form post to
 *   `/api/billing/checkout` was aborted before its redirect (`net::ERR_ABORTED`, the checkout never opened). Chrome
 *   enforces `form-action` across the redirect, not only on the action url. The forms here are same-origin by
 *   construction, so the directive was belt and braces; it cost the checkout, which is the opposite trade.
 *
 * Documents only. A JSON answer from an API route is not a page and needs no policy, and rewriting the request
 * headers of a form post was what broke the checkout redirect the first time this was tried.
 */

import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { TRUSTED_EMBED_HOSTS } from '@/config/embeds';

export function middleware(request: NextRequest): NextResponse {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const frameHosts = TRUSTED_EMBED_HOSTS.map((host) => `https://${host}`).join(' ');

  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    "connect-src 'self'",
    `frame-src 'self' ${frameHosts}`,
    "frame-ancestors 'self'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');

  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('Content-Security-Policy', policy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

/** Documents only: no static assets, and no API routes. A page needs the policy; a JSON answer does not, and a
 *  form post to an API route is a request whose headers must not be rewritten on the way in. */
export const config = {
  matcher: ['/((?!api|_next/static|_next/image|icons/|favicon.ico).*)'],
};
