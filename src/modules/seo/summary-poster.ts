/**
 * The summary poster: one lesson, as a picture, in about forty words.
 *
 * Ref 05 says the poster is a branded HTML page filled from the lesson's `summary`, its title and its criteria,
 * screenshotted at a fixed size - and ref 02 says the screenshot is Playwright's, because the browser is the only
 * thing here that shapes Arabic correctly. So this file decides *what* the poster says, and the page decides how
 * it looks; nothing draws letters.
 */
export interface PosterFacts {
  readonly title: string;
  readonly summary: string;
  readonly trackTitle: string;
  readonly criteria: readonly string[];
  readonly minutes: number;
}

export interface Poster {
  readonly title: string;
  readonly summary: string;
  readonly eyebrow: string;
  /** At most three: a poster that lists every criterion is a page, and nobody reads a page on a phone. */
  readonly criteria: readonly string[];
  readonly minutes: number;
}

export const POSTER_SIZE = { width: 1080, height: 1350 } as const;

/** The key a lesson's poster is stored under. The generator writes it and the lesson page asks for it, so both
 *  build it here rather than each spelling it out. */
export function posterKey(slug: string): string {
  return `summary-${slug}`;
}

export function posterOf(facts: PosterFacts): Poster {
  return {
    title: facts.title.trim(),
    summary: facts.summary.trim(),
    eyebrow: facts.trackTitle.trim(),
    criteria: facts.criteria
      .map((criterion) => criterion.trim())
      .filter(Boolean)
      .slice(0, 3),
    minutes: facts.minutes,
  };
}
