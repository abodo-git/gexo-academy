/**
 * Marking a quiz answer.
 *
 * A plain POST returning JSON: the page sends the lesson slug, which quiz block, and the options
 * the learner chose; the server answers right or wrong. Nothing about the key travels the other
 * way before a submission.
 */
import { z } from 'zod';
import { markQuiz } from '@/modules/lessons/quiz';

const Input = z.object({
  slug: z.string().min(1).max(120),
  index: z.number().int().min(0).max(200),
  chosen: z.array(z.number().int().min(0).max(50)).max(50),
});

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'bad-json' }, { status: 400 });
  }
  const parsed = Input.safeParse(body);
  if (!parsed.success) return Response.json({ error: 'bad-request' }, { status: 400 });

  const verdict = await markQuiz(parsed.data.slug, parsed.data.index, parsed.data.chosen);
  if (!verdict) return Response.json({ error: 'no-such-quiz' }, { status: 404 });
  return Response.json(verdict);
}
