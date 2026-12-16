import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { clear, hit } from '@/lib/rate-limit';
import { currentSessionId, getActor } from '@/lib/session';
import { markSessionProved } from '@/modules/auth/enrolment';
import { proveBackupCode, proveCode } from '@/modules/auth/prove';

/**
 * The second step of a sign-in: one code, once, for this session only.
 *
 * Both kinds of code are accepted here and both are single-use - the six digits through the step the database
 * records, a backup code by being removed as it is matched. The backup-code field is on the page from the first
 * day: a verify screen with no way past a lost phone is a lockout, and the person discovers that at the worst
 * possible moment.
 */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const code = String(form.get('code') ?? '').trim();
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const back = (why: string): Response =>
    NextResponse.redirect(
      new URL(`/${locale}/account/second-factor/verify?refused=${why}`, env.BETTER_AUTH_URL),
      303,
    );

  if (!hit(`second-factor:${actor.id}`, 5, 10 * 60 * 1000).allowed) return back('too-many');

  // Six digits is the authenticator; anything else is a backup code, which is longer and has its own alphabet.
  const result = /^\d{6}$/.test(code)
    ? await proveCode(actor.id, code)
    : await proveBackupCode(actor.id, code);

  if (result !== 'accepted') {
    const why = result === 'spent' ? 'code-used' : result === 'shape' ? 'code-shape' : 'code-wrong';
    return back(why);
  }

  const sessionId = await currentSessionId();
  if (!sessionId) return new Response('sign in first', { status: 401 });
  await markSessionProved(sessionId);
  // A proved code clears the count: the window is for guessing, not for signing in often.
  clear(`second-factor:${actor.id}`);

  return NextResponse.redirect(new URL(`/${locale}`, env.BETTER_AUTH_URL), 303);
}
