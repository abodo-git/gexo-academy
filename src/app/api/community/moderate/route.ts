/**
 * Hide or restore one question or answer, as a plain form post.
 *
 * The role check is the module's (`admin:access`, and never your own row); this route only carries the form
 * and sends the person back to the lesson they were reading.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { setHidden } from '@/modules/community/moderation';

const Input = z.object({
  slug: z.string().min(1).max(120),
  rowId: z.string().uuid(),
  intent: z.enum(['hide', 'restore']),
  reason: z.string().max(200).optional(),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    slug: form.get('slug'),
    rowId: form.get('rowId'),
    intent: form.get('intent'),
    reason: form.get('reason') ?? undefined,
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  const locale = parsed.data.locale;
  if (!actor) redirect(`/${locale}/login`);

  const lesson = await getLessonForReading(actor, parsed.data.slug);
  if (!lesson) return new Response('no such lesson', { status: 404 });

  const result = await setHidden(
    actor,
    parsed.data.rowId,
    parsed.data.intent === 'hide',
    parsed.data.reason ?? '',
  );
  const back = `/${locale}/lessons/${parsed.data.slug}`;
  redirect(`${back}?${result.ok ? `moderated=${parsed.data.intent}` : `refused=${result.reason}`}#questions`);
}
