'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { lessonIdForSlug, setStepDone } from '@/modules/lessons/progress';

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
