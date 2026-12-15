/**
 * One press on an answer's score, as a plain form post.
 *
 * The value comes from the button the person pressed (+1 or -1); what happens to their existing vote is the
 * module's rule, not the form's. The lesson is resolved through the page's own read question first, so a
 * lesson a person cannot read is one they cannot vote on either.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { answerAuthor } from '@/modules/community/questions';
import { vote } from '@/modules/community/votes';

const Input = z.object({
  slug: z.string().min(1).max(120),
  answerId: z.string().uuid(),
  value: z.coerce.number().int(),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    slug: form.get('slug'),
    answerId: form.get('answerId'),
    value: form.get('value'),
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  const locale = parsed.data.locale;
  if (!actor) redirect(`/${locale}/login`);

  const lesson = await getLessonForReading(actor, parsed.data.slug);
  if (!lesson) return new Response('no such lesson', { status: 404 });

  const authorId = await answerAuthor(parsed.data.answerId);
  if (!authorId) return new Response('no such answer', { status: 404 });

  const result = await vote(actor, parsed.data.answerId, parsed.data.value, authorId);
  const back = `/${locale}/lessons/${parsed.data.slug}`;
  redirect(`${back}?${result.ok ? 'voted=1' : `refused=${result.reason}`}#questions`);
}
