/**
 * Which badges a catalogue row shows.
 *
 * Pure, so the rule can be read and tested without a database or a page. Three facts
 * compete for the same line: whether the lesson is published, whether this reader has
 * done it, and whether its text is a sample. The rule they follow:
 *
 * - the reader's own state comes first, because what they did outranks what we have not
 *   published;
 * - a chapter where nothing is published says so once, on the card, instead of repeating
 *   the same word on every row - a badge on every row tells the reader nothing;
 * - the moment one lesson in the chapter is published, the chapter stops speaking for
 *   its rows and each row carries its own badge again.
 *
 * The collapse is computed from the lessons themselves, never from a count someone
 * assumed: a chapter that is all drafts today can mix tomorrow.
 */

export interface BadgeInput {
  readonly published: boolean;
  readonly state: 'in_progress' | 'completed' | null;
  readonly sample: boolean;
}

export interface RowBadges {
  readonly state: 'in_progress' | 'completed' | null;
  readonly draft: boolean;
  readonly sample: boolean;
}

export interface BadgePlan {
  /** True when the card should carry the draft note and the rows should not. */
  readonly chapterAllDrafts: boolean;
  readonly rows: readonly RowBadges[];
}

export function planBadges(lessons: readonly BadgeInput[]): BadgePlan {
  const chapterAllDrafts = lessons.length > 0 && lessons.every((lesson) => !lesson.published);
  return {
    chapterAllDrafts,
    rows: lessons.map((lesson) => ({
      state: lesson.state,
      draft: !lesson.published && !chapterAllDrafts,
      sample: lesson.sample,
    })),
  };
}
