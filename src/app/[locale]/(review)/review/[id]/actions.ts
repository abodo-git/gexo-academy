'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { revalidateProofRoutes } from '@/modules/lessons/proof-routes';
import { reviewProof } from '@/modules/lessons/proofs';

const Input = z.object({
  id: z.string().min(1).max(60),
  locale: z.enum(['ar', 'en']),
  decision: z.enum(['accept', 'redo']),
  feedback: z.string().max(1000).optional(),
});

/** The reviewer's decision. The reviewer is resolved here, never taken from the form,
 *  and the page reports what happened instead of a form that quietly did nothing. */
export async function reviewProofAction(formData: FormData): Promise<void> {
  const parsed = Input.safeParse({
    id: formData.get('id'),
    locale: formData.get('locale'),
    decision: formData.get('decision'),
    feedback: String(formData.get('feedback') ?? ''),
  });
  if (!parsed.success) redirect('/ar/review');

  const actor = await getActor();
  if (!actor) redirect('/' + parsed.data.locale + '/login');

  // The criteria arrive as the lesson's own sentences; the service keeps only the ones
  // that lesson actually carries.
  const missing = formData
    .getAll('missing')
    .map((value) => String(value))
    .slice(0, 6);

  const result = await reviewProof(
    actor,
    parsed.data.id,
    parsed.data.decision,
    parsed.data.feedback ?? '',
    missing,
  );
  // Every route that shows this proof's state, from the one list - including the learner's
  // own page, which is the one that was missing when a decided proof stayed on screen as
  // pending.
  if (result.lessonSlug) revalidateProofRoutes(result.lessonSlug);

  if (!result.ok) redirect('/' + parsed.data.locale + '/review/' + parsed.data.id + '?result=refused');
  redirect('/' + parsed.data.locale + '/review?done=' + parsed.data.decision);
}
