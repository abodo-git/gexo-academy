import { and, eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { twoFactor, user } from '@/db/schema';
import { db } from '@/lib/db';
import { env } from '@/lib/env';
import { getActor } from '@/lib/session';
import { verifyTotp } from '@/modules/auth/totp';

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

  if (!/^\d{6}$/.test(code)) return wrong('code-shape');

  const rows = await db
    .select({ id: twoFactor.id, secret: twoFactor.secret, verified: twoFactor.verified })
    .from(twoFactor)
    .where(eq(twoFactor.userId, actor.id))
    .limit(1);
  const row = rows[0];
  if (!row) return wrong('code-shape');

  if (!verifyTotp(row.secret, code)) return wrong('code-wrong');

  await db
    .update(twoFactor)
    .set({ verified: true })
    .where(and(eq(twoFactor.id, row.id), eq(twoFactor.userId, actor.id)));
  await db.update(user).set({ twoFactorEnabled: true }).where(eq(user.id, actor.id));

  const response = NextResponse.redirect(new URL(`/${locale}/account?enrolled=1`, env.BETTER_AUTH_URL), 303);
  response.cookies.delete('two-factor-setup');
  return response;
}
