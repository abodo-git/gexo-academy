import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { deleteAccount } from '@/modules/users/delete';

const Input = z.object({ confirm: z.string().max(200), locale: z.enum(['ar', 'en']).default('ar') });

/** Deleting my account: a form post, the typed confirmation, and nothing else. */
export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({ confirm: form.get('confirm') ?? '', locale: form.get('locale') ?? 'ar' });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const outcome = await deleteAccount(actor, parsed.data.confirm);
  if (!outcome.ok) redirect(`/${parsed.data.locale}/account?refused=${outcome.reason}`);

  // The session row went with the account, so the cookie no longer authenticates anything; the page it lands on
  // says so rather than pretending a signed-out visitor is still signed in.
  redirect(`/${parsed.data.locale}?deleted=1`);
}
