/**
 * Step identity across imports.
 *
 * A step id is an importer concern, not a format one: the format allows an explicit
 * `{#step-create}` on a step title, and otherwise the importer assigns one. The
 * promise is that a surviving step is never renumbered, because progress, proofs and
 * "the step where people stop" all point at a step id.
 *
 * Matching order on re-import: an explicit id, then the previous id by title, then
 * the previous step at the same position. Position comes last because it is the
 * weakest signal: it decides only when the title says nothing, which is exactly the
 * renamed step.
 */
import { createHash } from 'node:crypto';

export interface StepLike {
  readonly id?: string;
  readonly title: string;
}

const EXPLICIT_ID = /\{#([a-z0-9-]+)\}\s*$/;

export function normalizeTitle(title: string): string {
  return title
    .replace(EXPLICIT_ID, '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .toLowerCase();
}

export function explicitId(title: string): string | null {
  const match = EXPLICIT_ID.exec(title);
  return match?.[1] ?? null;
}

export function titleHash(title: string): string {
  return createHash('sha1').update(normalizeTitle(title)).digest('hex').slice(0, 10);
}

export function stripExplicitId(title: string): string {
  return title.replace(/\s*\{#[a-z0-9-]+\}\s*$/, '').trim();
}

function tokens(title: string): string[] {
  return normalizeTitle(title)
    .split(' ')
    .filter((token) => token.length >= 3);
}

/** True when two titles still share a word: «انقل الملفات» and «انقل الملفات إلى جارٍ»
 *  are the same step, «ثالثاً» and «رابعاً» are not. */
export function sharesToken(a: string, b: string): boolean {
  const left = new Set(tokens(a));
  return tokens(b).some((token) => left.has(token));
}

/**
 * Assign ids to the incoming steps, reusing the previous ids for steps that survive.
 * `previous` is the step list of the version being replaced, in order.
 */
export function assignStepIds(
  incoming: readonly StepLike[],
  previous: readonly StepLike[],
): { id: string; title: string }[] {
  const taken = new Set<string>();
  const claimed = new Set<number>();
  const result: (string | null)[] = incoming.map(() => null);

  // 1. An explicit id in the file wins, even over a previous id.
  incoming.forEach((step, index) => {
    const declared = explicitId(step.title);
    if (declared && !taken.has(declared)) {
      result[index] = declared;
      taken.add(declared);
    }
  });

  // 2. The same step under the same title.
  incoming.forEach((step, index) => {
    if (result[index]) return;
    const wanted = normalizeTitle(step.title);
    const match = previous.findIndex(
      (candidate, position) =>
        !claimed.has(position) &&
        candidate.id !== undefined &&
        !taken.has(candidate.id) &&
        normalizeTitle(candidate.title) === wanted,
    );
    const id = match >= 0 ? previous[match]?.id : undefined;
    if (id) {
      result[index] = id;
      taken.add(id);
      claimed.add(match);
    }
  });

  // 3. A previous step that still shares a word, nearest position first. The shared
  // word is what makes this a rename rather than a replacement; position only decides
  // between candidates. Position alone would hand a removed step's id to whatever
  // step landed there, which is the opposite of the promise: a new step gets a new id.
  incoming.forEach((step, index) => {
    if (result[index]) return;
    let best: { id: string; distance: number } | null = null;
    previous.forEach((candidate, position) => {
      if (!candidate.id || taken.has(candidate.id) || claimed.has(position)) return;
      if (!sharesToken(step.title, candidate.title)) return;
      const distance = Math.abs(position - index);
      if (!best || distance < best.distance) best = { id: candidate.id, distance };
    });
    if (!best) return;
    const found: { id: string; distance: number } = best;
    result[index] = found.id;
    taken.add(found.id);
    const position = previous.findIndex((candidate) => candidate.id === found.id);
    if (position >= 0) claimed.add(position);
  });

  // 4. Anything left is new, and gets a stable id derived from its title.
  return incoming.map((step, index) => {
    const title = stripExplicitId(step.title);
    let id = result[index];
    if (!id) {
      const base = titleHash(title);
      id = base;
      let suffix = 2;
      while (taken.has(id)) {
        id = base + '-' + suffix;
        suffix += 1;
      }
      taken.add(id);
    }
    return { id, title };
  });
}
