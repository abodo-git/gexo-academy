import { revalidatePath } from 'next/cache';

/**
 * Every route that shows the state of a proof, in one place.
 *
 * This exists because the same bug arrived twice: a reviewer decided a proof and the
 * learner's page kept showing the old state, because the action refreshed the queue and
 * the catalogue but not the page the learner had open. Adding `/lessons/<slug>` by hand
 * fixed that instance; the next route that shows a proof - a dashboard, a profile - would
 * be forgotten the same way.
 *
 * So the list is here, every mutation refreshes it through `revalidateProofRoutes`, and
 * `tests/unit/proof-routes.test.ts` fails if a file that changes a proof forgets to call
 * it. Adding a screen means adding its path here once, and every mutation picks it up.
 */
export const PROOF_STATE_PATHS = ['/lessons', '/review'] as const;

/** The paths to refresh for a decision or a submission about this lesson. */
export function proofRoutesForLesson(lessonSlug: string): string[] {
  return [...PROOF_STATE_PATHS, `/lessons/${lessonSlug}`];
}

export function revalidateProofRoutes(lessonSlug: string): void {
  for (const path of proofRoutesForLesson(lessonSlug)) revalidatePath(path);
}
