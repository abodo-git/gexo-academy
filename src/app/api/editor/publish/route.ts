/**
 * The publish switch, as a plain form POST.
 *
 * A form post rather than a server action on purpose: the refusal has to be testable
 * with the same request a browser makes. The e2e posts this URL as an `editor` and
 * expects the service to refuse, which is the parent's rule - an editor must not publish
 * "even by a direct request" - measured instead of promised by a hidden button.
 *
 * Who is asking comes from the session, never from the form. The form carries the
 * lesson id and the intent; nothing else is trusted.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { publishLesson, unpublishLesson } from '@/modules/content/publication';

const Input = z.object({
  id: z.string().min(1).max(60),
  intent: z.enum(['publish', 'unpublish']),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    id: form.get('id'),
    intent: form.get('intent'),
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  if (!actor) return new Response('sign in first', { status: 401 });

  const { id, intent, locale } = parsed.data;
  const result = intent === 'publish' ? await publishLesson(actor, id) : await unpublishLesson(actor, id);

  // A refusal is a real answer, not a silent no-op: the page says which one it was.
  const back = '/' + locale + '/editor?' + (result.ok ? 'done=' + intent : 'refused=' + result.reason);
  redirect(back);
}
