import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getActor } from '@/lib/session';

/** Prove the secret once: a code from the authenticator turns the pending enrolment into a real one. */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const code = String(form.get('code') ?? '').trim();
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  if (!/^\d{6}$/.test(code)) redirect(`/${locale}/account/second-factor?step=confirm&refused=code-shape`);

  try {
    await auth.api.verifyTOTP({ headers: await headers(), body: { code } });
  } catch {
    // A wrong code is a refusal, not a crash: the person tries again with the next one.
    redirect(`/${locale}/account/second-factor?step=confirm&refused=code-wrong`);
  }

  const jar = await cookies();
  jar.delete('two-factor-setup');
  redirect(`/${locale}/account?enrolled=1`);
}
