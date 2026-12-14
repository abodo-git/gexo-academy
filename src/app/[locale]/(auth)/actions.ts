'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { z } from 'zod';
import { auth } from '@/lib/auth';

const Email = z.object({ email: z.email() });

/** Send the magic link. The reply never says whether the address has an account:
 *  that is not a detail a stranger gets to ask about. */
export async function sendMagicLinkAction(formData: FormData): Promise<void> {
  const locale = String(formData.get('locale') ?? 'ar');
  const parsed = Email.safeParse({ email: formData.get('email') });

  if (!parsed.success) redirect(`/${locale}/login?error=invalid`);

  let failed = false;
  try {
    await auth.api.signInMagicLink({
      body: { email: parsed.data.email, callbackURL: `/${locale}` },
      headers: await headers(),
    });
  } catch {
    failed = true;
  }

  redirect(`/${locale}/login?${failed ? 'error=failed' : 'sent=1'}`);
}

export async function signOutAction(): Promise<void> {
  const locale = await getLocale();
  await auth.api.signOut({ headers: await headers() });
  // The header is rendered in the layout: drop it from the client router cache or
  // the signed-out visitor keeps seeing the sign-out button.
  revalidatePath('/', 'layout');
  redirect(`/${locale}`);
}
