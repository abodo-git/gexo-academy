'use server';

import { revalidatePath } from 'next/cache';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { lessonIdForSlug, setStepDone } from '@/modules/lessons/progress';
import { revalidateProofRoutes } from '@/modules/lessons/proof-routes';
import { submitProof } from '@/modules/lessons/proofs';

const Input = z.object({
  slug: z.string().min(1).max(120),
  stepId: z.string().min(1).max(60),
  done: z.enum(['true', 'false']),
});

/**
 * Tick or untick one step. The reader is resolved here rather than trusted from the
 * form, and the step ids come from the stored lesson, so a crafted request can only
 * mark a step that exists in a lesson the person may already read.
 */
export async function markStepAction(formData: FormData): Promise<void> {
  const parsed = Input.safeParse({
    slug: formData.get('slug'),
    stepId: formData.get('stepId'),
    done: formData.get('done'),
  });
  if (!parsed.success) return;

  const actor = await getActor();
  if (!actor) return;

  const lesson = await getLessonForReading(actor, parsed.data.slug);
  if (!lesson) return;

  const lessonId = await lessonIdForSlug(parsed.data.slug);
  if (!lessonId) return;

  const stepIds = lesson.content.do.steps.map((step) => step.id).filter((id): id is string => Boolean(id));

  await setStepDone(actor, lessonId, parsed.data.stepId, parsed.data.done === 'true', stepIds);
  revalidatePath('/lessons/' + parsed.data.slug);
}

/**
 * Submit the lesson's proof. The file is read here, the reader is resolved here, and
 * the answer is a redirect carrying a code the page translates - never a silent no-op,
 * because a form that does nothing when it refuses is worse than a form that refuses.
 */
export async function submitProofAction(formData: FormData): Promise<void> {
  const slug = String(formData.get('slug') ?? '');
  const locale = String(formData.get('locale') ?? 'ar');
  const back = '/' + locale + '/lessons/' + slug;

  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');

  const lesson = await getLessonForReading(actor, slug);
  if (!lesson) notFound();
  const lessonId = await lessonIdForSlug(slug);
  if (!lessonId) notFound();

  const note = String(formData.get('note') ?? '').trim();
  const upload = formData.get('file');
  let file: { bytes: Uint8Array; mime: string; filename: string } | undefined;
  if (upload instanceof File && upload.size > 0) {
    file = {
      bytes: new Uint8Array(await upload.arrayBuffer()),
      mime: upload.type || 'application/octet-stream',
      filename: upload.name,
    };
  }

  const result = await submitProof(actor, {
    lessonId,
    lesson: lesson.content,
    ...(note ? { note } : {}),
    ...(file ? { file } : {}),
  });

  // Every route that shows this proof's state, from the one list: the lesson page, the
  // catalogue, the queue.
  revalidateProofRoutes(slug);
  const code = result.problem ?? (result.ok ? 'sent' : 'failed');
  redirect(back + '?proof=' + code);
}
