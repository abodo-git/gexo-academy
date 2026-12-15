/**
 * Asking, answering and accepting, as plain form posts.
 *
 * A form post rather than a server action for the same reason the publish switch is one: the refusal has to
 * be testable with the same request a browser makes.
 *
 * **Who may ask** is decided by the same read the page makes: the route resolves the lesson through
 * `getLessonForReading` and refuses when it comes back null. That covers a draft, a paid lesson without an
 * entitlement, and a lesson that does not exist - one question, one answer, no second rule to drift from
 * the page's.
 */
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { acceptAnswer, answerQuestion, askQuestion } from '@/modules/community/questions';

const Input = z.object({
  slug: z.string().min(1).max(120),
  intent: z.enum(['ask', 'answer', 'accept']),
  body: z.string().max(2_000).optional(),
  questionId: z.string().uuid().optional(),
  answerId: z.string().uuid().optional(),
  locale: z.enum(['ar', 'en']).default('ar'),
});

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const parsed = Input.safeParse({
    slug: form.get('slug'),
    intent: form.get('intent'),
    body: form.get('body') ?? undefined,
    questionId: form.get('questionId') ?? undefined,
    answerId: form.get('answerId') ?? undefined,
    locale: form.get('locale') ?? 'ar',
  });
  if (!parsed.success) return new Response('bad request', { status: 400 });

  const actor = await getActor();
  if (!actor) redirect(`/${parsed.data.locale}/login`);

  const { slug, intent, body, questionId, answerId, locale } = parsed.data;
  const back = `/${locale}/lessons/${slug}`;

  // The read check, before any write: a lesson this person cannot read is a lesson they cannot ask on.
  const lesson = await getLessonForReading(actor, slug);
  if (!lesson) return new Response('no such lesson', { status: 404 });

  if (intent === 'ask') {
    const result = await askQuestion(actor, lesson.id, body ?? '');
    redirect(`${back}?${result.ok ? `asked=${result.id}` : `refused=${result.reason}`}#questions`);
  }
  if (intent === 'answer' && questionId) {
    const result = await answerQuestion(actor, questionId, body ?? '');
    redirect(`${back}?${result.ok ? `answered=${result.id}` : `refused=${result.reason}`}#questions`);
  }
  if (intent === 'accept' && questionId && answerId) {
    const result = await acceptAnswer(actor, questionId, answerId);
    redirect(`${back}?${result.ok ? 'accepted=1' : `refused=${result.reason}`}#questions`);
  }
  return new Response('bad request', { status: 400 });
}
