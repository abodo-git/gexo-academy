import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { user } from '@/db/schema';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { clear, hit } from '@/lib/rate-limit';
import { currentSessionId, getActor } from '@/lib/session';
import { markSessionProved } from '@/modules/auth/enrolment';
import { proveCode } from '@/modules/auth/prove';

/** Prove the secret once: a code from the authenticator turns the pending enrolment into a real one. */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const code = String(form.get('code') ?? '').trim();
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const wrong = (why: string): Response =>
    NextResponse.redirect(
      new URL(`/${locale}/account/second-factor?step=confirm&refused=${why}`, env.BETTER_AUTH_URL),
      303,
    );

  // Five tries per account per ten minutes. Against a six-digit code that makes guessing hopeless, and it is the
  // limit a person never meets while typing a code from their own phone.
  if (!hit(`second-factor:${actor.id}`, 5, 10 * 60 * 1000).allowed) return wrong('too-many');

  const result = await proveCode(actor.id, code);
  if (result !== 'accepted') {
    // 'spent' is its own word on purpose: it means this code was already used, which is what a person sees if they
    // submit the same code twice - and what an attacker sees if they replay one they watched.
    return wrong(result === 'spent' ? 'code-used' : result === 'wrong' ? 'code-wrong' : 'code-shape');
  }

  await db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, actor.id));
  // The session that enrolled has just proved the secret, so it counts as proved: turning the second factor on must
  // not throw the person who just set it up back to a screen asking for the same code.
  const sessionId = await currentSessionId();
  if (sessionId) await markSessionProved(sessionId);
  // A proved code clears the count: the window is for guessing, not for signing in often.
  clear(`second-factor:${actor.id}`);

  const response = NextResponse.redirect(new URL(`/${locale}/account?enrolled=1`, env.BETTER_AUTH_URL), 303);
  response.cookies.delete('two-factor-setup');
  return response;
}
