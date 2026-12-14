/**
 * A chapter ends with its challenge. No lesson comes after it.
 *
 * The rule is in ref 01 ("لا درس جديد بعد التحدّي") and it is not decoration: the
 * challenge is the chapter's task, and the «ارجع إلى» card points a learner at the
 * lessons that fix a failed criterion. A lesson that arrives after the challenge makes
 * that card point at work the learner was never told to do first, and nothing on the page
 * would look wrong.
 *
 * Pure, so the rule can be tested without a database or a file: the importer reads the
 * chapter's rows, calls this, and refuses the file that broke it.
 */

export interface PlacedItem {
  readonly slug: string;
  readonly kind: 'lesson' | 'challenge';
  readonly position: number;
}

/** The problem as a sentence naming both files, or null when the order is sound. */
export function challengeOrderProblem(items: readonly PlacedItem[]): string | null {
  const challenge = items.find((item) => item.kind === 'challenge');
  if (!challenge) return null;

  const after = items.filter((item) => item.kind === 'lesson' && item.position > challenge.position);
  if (after.length === 0) return null;

  const names = after.map((item) => item.slug).join(', ');
  return `the challenge "${challenge.slug}" must be the last item in its chapter, but ${names} comes after it`;
}
