import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { proofRoutesForLesson } from '@/modules/lessons/proof-routes';

/** Every route that shows a proof's state is refreshed by every mutation that changes it.
 *
 *  The rule is checked rather than remembered: a file that calls a proof mutator must also
 *  call `revalidateProofRoutes`. Two bugs of this shape have already shipped. */

const MUTATORS = /\b(submitProof|reviewProof)\s*\(/;
const REFRESH = /\brevalidateProofRoutes\s*\(/;

function sources(dir: string): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...sources(full));
    else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      found.push({ path: full.replace(/\\/g, '/'), text: readFileSync(full, 'utf8') });
    }
  }
  return found;
}

function mutationsWithoutRefresh(files: readonly { path: string; text: string }[]): string[] {
  return files
    .filter((file) => !file.path.endsWith('proofs.ts'))
    .filter((file) => MUTATORS.test(file.text))
    .filter((file) => !REFRESH.test(file.text))
    .map((file) => file.path);
}

describe('proof routes', () => {
  it('refreshes the lesson the proof belongs to, and every listing', () => {
    expect(proofRoutesForLesson('start-02-goal-sentence')).toEqual([
      '/lessons',
      '/review',
      '/lessons/start-02-goal-sentence',
    ]);
  });

  it('catches a mutator that forgets to refresh', () => {
    const invented = [
      { path: 'src/somewhere/actions.ts', text: 'await reviewProof(actor, id, "accept", "");' },
    ];
    expect(mutationsWithoutRefresh(invented)).toEqual(['src/somewhere/actions.ts']);
  });

  it('accepts one that refreshes', () => {
    const fine = [
      { path: 'src/somewhere/actions.ts', text: 'await reviewProof(...); revalidateProofRoutes(slug);' },
    ];
    expect(mutationsWithoutRefresh(fine)).toEqual([]);
  });

  it('finds no mutator in the source that forgets', () => {
    const files = sources('src').map((file) => ({
      path: file.path.replace(/^.*?src\//, 'src/'),
      text: file.text,
    }));
    expect(mutationsWithoutRefresh(files)).toEqual([]);
  });
});
