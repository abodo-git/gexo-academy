import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { getActor } from '@/lib/session';

/** Start enrolment: the plugin mints a secret and answers with the otpauth uri and the backup codes. */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const result = await auth.api.enableTwoFactor({ headers: await headers(), body: { method: 'totp' } });
  if (result.method !== 'totp') redirect(`/${locale}/account/second-factor?refused=code-shape`);
  // The uri and the codes are shown once, on the page that asked for them, and never read back out of the database.
  const jar = await cookies();
  jar.set('two-factor-setup', JSON.stringify({ uri: result.totpURI, codes: result.backupCodes }), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 600,
  });
  redirect(`/${locale}/account/second-factor?step=confirm`);
}
