/**
 * Rate a lesson: the stars, whether it helped, and where you got stuck.
 *
 * A plain form post for the same reason the Q&A route is one, and with the same guard: the lesson is
 * resolved through `getLessonForReading`, so a lesson this person cannot read is a lesson they cannot rate.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { rateLesson } from '@/modules/community/ratings';

const Input = z.object({
  slug: z.string().min(1).max(120),
  stars: z.coerce.number().int().min(1).max(5),
  useful: z.string().optional(),
  stuckStepId: z.string().max(60).optional(),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    slug: form.get('slug'),
    stars: form.get('stars'),
    useful: form.get('useful') ?? undefined,
    stuckStepId: form.get('stuckStepId') ?? undefined,
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  const locale = parsed.data.locale;
  if (!actor) redirect(`/${locale}/login`);

  const lesson = await getLessonForReading(actor, parsed.data.slug);
  if (!lesson) return new Response('no such lesson', { status: 404 });

  const result = await rateLesson(actor, lesson.id, {
    stars: parsed.data.stars,
    useful: parsed.data.useful === 'on' || parsed.data.useful === 'true',
    stuckStepId: parsed.data.stuckStepId || null,
  });
  const back = `/${locale}/lessons/${parsed.data.slug}`;
  redirect(`${back}?${result.ok ? 'rated=1' : `refused=${result.reason}`}#rating`);
}
