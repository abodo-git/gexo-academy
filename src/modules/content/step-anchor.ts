/**
 * Where a step lives in the source an author edits.
 *
 * Phase 6's acceptance says the "where people got stuck" report opens the editor *at the step*. The editor is one
 * textarea holding the markdown, so landing on a step means finding its line - and a step is a heading, whose id the
 * importer derived from its title (`src/modules/lessons/steps.ts`) unless the author wrote an explicit `{#id}`.
 *
 * So the search is exact rather than fuzzy: a heading matches when its explicit id is the one asked for, or when its
 * normalised title hashes to it. Both are the same functions the importer uses, which is why a step found here is the
 * step the report was about rather than a step that reads similarly.
 */
import { explicitId, stripExplicitId, titleHash } from '@/modules/lessons/steps';

const HEADING = /^\s{0,3}#{1,6}\s+(.+?)\s*$/;

/** The 1-based line of the heading that carries this step id, or null when the source no longer has it. */
export function findStepLine(source: string, stepId: string): number | null {
  const lines = source.split('\n');
  for (const [index, line] of lines.entries()) {
    const heading = HEADING.exec(line);
    if (!heading) continue;
    const title = heading[1] ?? '';
    const explicit = explicitId(title);
    if (explicit === stepId) return index + 1;
    // No explicit id in the source: the importer's id is the hash of the title, so the title is the way back.
    if (explicit === null && titleHash(stripExplicitId(title)) === stepId) return index + 1;
  }
  return null;
}

/** The character range of a line in the source, so a textarea can select exactly it. */
export function lineRange(source: string, line: number): { readonly start: number; readonly end: number } {
  const lines = source.split('\n');
  const clamped = Math.min(Math.max(line, 1), Math.max(lines.length, 1));
  let start = 0;
  for (let index = 0; index < clamped - 1; index += 1) start += (lines[index]?.length ?? 0) + 1;
  return { start, end: start + (lines[clamped - 1]?.length ?? 0) };
}
