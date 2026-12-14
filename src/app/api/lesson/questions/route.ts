/**
 * The question bank over the wire: what a page may show, and the marking of one answer.
 *
 * `GET ?slug=...` returns the public shape - no answer field exists in it - and `POST` marks one
 * answer on the server. Both are plain endpoints so the acceptance ("the correct answer is not in
 * the client payload before submission") can be measured by reading the response, not by trusting
 * a component.
 */
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { listQuestions, submitAnswer } from '@/modules/assessment/bank';

export async function GET(request: Request): Promise<Response> {
  const slug = new URL(request.url).searchParams.get('slug') ?? '';
  if (slug === '') return Response.json({ error: 'bad-request' }, { status: 400 });
  const actor = await getActor();
  const questions = await listQuestions(actor, slug);
  return Response.json({ questions });
}

const Answer = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('single'), chosen: z.number().int().min(0).max(50) }),
  z.object({ kind: z.literal('multiple'), chosen: z.array(z.number().int().min(0).max(50)).max(50) }),
  z.object({ kind: z.literal('true-false'), chosen: z.boolean() }),
  z.object({ kind: z.literal('short'), text: z.string().max(500) }),
  z.object({ kind: z.literal('order'), order: z.array(z.number().int().min(0).max(50)).max(50) }),
  z.object({
    kind: z.literal('match'),
    pairs: z
      .array(z.object({ left: z.number().int().min(0).max(50), right: z.number().int().min(0).max(50) }))
      .max(50),
  }),
  z.object({ kind: z.literal('numeric'), value: z.number() }),
]);

const Input = z.object({ questionId: z.string().min(1).max(60), answer: Answer });

export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'bad-json' }, { status: 400 });
  }
  const parsed = Input.safeParse(body);
  if (!parsed.success) return Response.json({ error: 'bad-request' }, { status: 400 });

  const actor = await getActor();
  const result = await submitAnswer(actor, parsed.data.questionId, parsed.data.answer);
  if (!result) return Response.json({ error: 'no-such-question' }, { status: 404 });
  return Response.json(result);
}
