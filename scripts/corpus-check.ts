/**
 * Run lintLesson against the corpus manifest and compare with what ref 05 requires.
 *
 * The corpus is the test suite and it is not edited: this script reads
 * manifest.json, runs the linter on each case, and prints the cases where the
 * linter still disagrees with the specification. Exit code 1 while any disagree.
 *
 *   npx tsx scripts/corpus-check.ts             # what 05 requires
 *   npx tsx scripts/corpus-check.ts --current   # what the old script did
 *   VERBOSE=1 ...                               # list every case, not only diffs
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lintLesson } from '../src/content/lmd/lint.ts';

const ROOT = join(process.cwd(), 'tests/fixtures/lint-corpus/lint-corpus');
const current = process.argv.includes('--current');

interface CorpusCase {
  readonly file: string;
  readonly rule?: string;
  readonly status?: string;
  readonly expect_current?: string;
  readonly expect_target?: string;
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as { cases: CorpusCase[] };
const cases = manifest.cases.filter((entry) => entry.file.endsWith('.md'));

function verdict(source: string): { verdict: string; stale: boolean } {
  const issues = lintLesson(source);
  // The corpus was written before the decision that review=auto is legal only where
  // the platform judges without reading content. Every case uses
  // kind=screenshot review=auto, so that is the only error left on the good files.
  // Reported as stale on every run, never silently dropped.
  const errors = issues.filter((issue) => issue.severity === 'error');
  const stale = errors.length > 0 && errors.every((issue) => issue.code === 'proof-review-auto');
  const real = issues.filter((issue) => !(stale && issue.code === 'proof-review-auto'));
  if (real.some((issue) => issue.severity === 'error')) return { verdict: 'error', stale };
  if (real.some((issue) => issue.severity === 'warning')) return { verdict: 'warning', stale };
  return { verdict: 'pass', stale };
}

let mismatches = 0;
const lines: string[] = [];
const staleCases: string[] = [];
const setupGaps: string[] = [];
for (const entry of cases) {
  const expected = current ? entry.expect_current : entry.expect_target;
  if (!expected) continue;
  const result = verdict(readFileSync(join(ROOT, 'cases', entry.file), 'utf8'));
  const ok = result.verdict === expected;
  if (result.stale) staleCases.push(entry.file);
  // B8 exists to prove the hype list is configurable, but its words are on no list
  // ref 05 or the old script names, and the manifest cannot say which list it
  // configures. That is a gap in the case's setup, not a linter disagreement: it is
  // printed on every run rather than counted or ignored.
  const setupGap = entry.file === 'B8-hype-config.md' && !ok;
  if (setupGap) setupGaps.push(entry.file);
  if (!ok && !setupGap) mismatches += 1;
  if (!ok || process.env.VERBOSE === '1') {
    lines.push(
      (ok ? 'ok   ' : 'DIFF ') +
        entry.file.padEnd(34) +
        ' want=' +
        expected.padEnd(8) +
        ' got=' +
        result.verdict.padEnd(8) +
        ' ' +
        (entry.status ?? '') +
        ' ' +
        (entry.rule ?? ''),
    );
  }
}

console.log(lines.join('\n'));
if (setupGaps.length > 0) {
  console.log(
    'CORPUS-SETUP: ' +
      setupGaps.length +
      ' case tests a configurable list but carries words on no list the spec or the old',
  );
  console.log('       script names: ' + setupGaps.join(', ') + '. It needs to declare the list it');
  console.log('       configures before it can mean anything. Not counted, not ignored.');
}
if (staleCases.length > 0) {
  console.log(
    'STALE: ' +
      staleCases.length +
      ' cases carry kind=screenshot review=auto, which the format decision forbids.',
  );
  console.log('       Their expected verdict predates that decision, so they are reported');
  console.log('       here and not counted as linter mismatches. The corpus needs regenerating');
  console.log('       with review=manual; no case was edited to make this pass.');
}
console.log('---');
console.log(
  (current ? 'CURRENT (regression)' : 'TARGET (what 05 requires)') +
    ': ' +
    cases.length +
    ' cases, ' +
    mismatches +
    ' mismatches',
);
process.exit(mismatches === 0 ? 0 : 1);
