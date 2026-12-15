import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { twoFactor } from '@/db/schema';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { getActor } from '@/lib/session';
import { hashCodes } from '@/modules/auth/prove';
import { backupCodes, generateSecret, totpUri } from '@/modules/auth/totp';

/**
 * Start enrolment: mint a secret, keep it unverified, and show it once.
 *
 * The secret is written to our own table rather than driven through the plugin's HTTP endpoint: that endpoint
 * rotates the session cookie, and a plain form post has nowhere to carry a rotated cookie, so the person was signed
 * out on the next page. The algorithm is ours (`src/modules/auth/totp.ts`), tested against the RFC's vector, and the
 * secret never leaves the server - the page shows the uri, not the code.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const secret = generateSecret();
  const codes = backupCodes();
  // A fresh attempt replaces an old unverified one: two live secrets for one account is one too many.
  await db.delete(twoFactor).where(eq(twoFactor.userId, actor.id));
  await db.insert(twoFactor).values({
    id: randomUUID(),
    userId: actor.id,
    secret,
    // The codes are shown once, in the cookie below, and only their hashes are kept: a leaked table of plain
    // strings is ten sign-ins for whoever reads it.
    backupCodes: JSON.stringify(hashCodes(codes)),
    backupCodesRemaining: codes.length,
    verified: false,
  });

  const response = NextResponse.redirect(
    new URL(`/${locale}/account/second-factor?step=confirm`, env.BETTER_AUTH_URL),
    303,
  );
  response.cookies.set('two-factor-setup', JSON.stringify({ uri: totpUri(secret, actor.email), codes }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });
  return response;
}
