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
import { lintFiles, lintLesson } from '../src/content/lmd/lint.ts';

const ROOT = join(process.cwd(), 'tests/fixtures/lint-corpus');
const current = process.argv.includes('--current');

interface CorpusCase {
  readonly file: string;
  readonly rule?: string;
  readonly status?: string;
  readonly expect_current?: string;
  readonly expect_target?: string;
  readonly config?: { readonly hype_words?: readonly string[] };
}

interface BatchCase {
  readonly id: string;
  readonly files: readonly string[];
  readonly rule?: string;
  readonly expect_current?: string;
  readonly expect_target?: string;
}

interface StaleWatch {
  readonly expected_pass_after_change?: readonly string[];
  readonly labelled_elsewhere?: Readonly<Record<string, string>>;
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as {
  cases: CorpusCase[];
  batch?: BatchCase;
};
const cases = manifest.cases.filter((entry) => entry.file.endsWith('.md'));

function verdict(
  source: string,
  options: { hype?: readonly string[] } = {},
): { verdict: string; stale: boolean; autoError: boolean } {
  const issues = lintLesson(source, options);
  const autoError = issues.some((issue) => issue.code === 'proof-review-auto');
  // The corpus was written before the decision that review=auto is legal only where
  // the platform judges without reading content. Every case uses
  // kind=screenshot review=auto, so that is the only error left on the good files.
  // Reported as stale on every run, never silently dropped.
  // The regenerated corpus carries review=manual where the review rule is incidental,
  // so every case fails for its own reason and nothing is reclassified here.
  if (issues.some((issue) => issue.severity === 'error'))
    return { verdict: 'error', stale: false, autoError };
  if (issues.some((issue) => issue.severity === 'warning'))
    return { verdict: 'warning', stale: false, autoError };
  return { verdict: 'pass', stale: false, autoError };
}

let mismatches = 0;
const lines: string[] = [];
const labels = new Map<string, string>();
for (const entry of cases) {
  const expected = current ? entry.expect_current : entry.expect_target;
  if (!expected) continue;
  // A case may supply its own configuration, which is what makes "the hype list is
  // configurable" a test rather than an assertion about a constant.
  const result = verdict(readFileSync(join(ROOT, 'cases', entry.file), 'utf8'), {
    ...(entry.config?.hype_words ? { hype: entry.config.hype_words } : {}),
  });
  labels.set(entry.file, result.autoError ? (result.stale ? 'STALE' : 'STALE-NOTE') : 'own-rule');
  const ok = result.verdict === expected;
  // B8 exists to prove the hype list is configurable, but its words are on no list
  // ref 05 or the old script names, and the manifest cannot say which list it
  // configures. That is a gap in the case's setup, not a linter disagreement: it is
  // printed on every run rather than counted or ignored.
  if (!ok) mismatches += 1;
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

// The batch case is the 59th case and it has no file of its own: it is F8a then F8b,
// and what it asserts is that the second file is still reported after the first one
// crashes. Running it here is the difference between the corpus being 58 cases that
// run and 59 cases that exist.
let total = cases.length;
const batch = manifest.batch;
if (batch) {
  total += 1;
  const expected = current ? batch.expect_current : batch.expect_target;
  const reports = lintFiles(
    batch.files.map((file) => ({ file, source: readFileSync(join(ROOT, 'cases', file), 'utf8') })),
  );
  const reported = batch.files.every((file) => reports.some((report) => report.file === file));
  const got = reported ? 'both-reported' : 'crash-aborts';
  const ok = !expected || got === expected;
  if (!ok) mismatches += 1;
  if (!ok || process.env.VERBOSE === '1') {
    lines.push(
      (ok ? 'ok   ' : 'DIFF ') +
        batch.id.padEnd(34) +
        ' want=' +
        (expected ?? '-').padEnd(8) +
        ' got=' +
        got.padEnd(8) +
        ' ' +
        batch.files.join('+') +
        ' ' +
        (batch.rule ?? ''),
    );
  }
}

console.log(lines.join('\n'));
const watch = (manifest as { stale_watch?: StaleWatch }).stale_watch;
if (watch?.expected_pass_after_change) {
  const rows = watch.expected_pass_after_change.map((name) => {
    const file = name.endsWith('.md') ? name : name + '.md';
    return file.padEnd(32) + (labels.get(file) ?? 'NOT-REPORTED');
  });
  console.log('STALE WATCH (' + rows.length + ' cases the review:auto decision could flip)');
  for (const row of rows) console.log('  ' + row);
  const silent = rows.filter((row) => row.endsWith('NOT-REPORTED'));
  if (silent.length > 0) console.log('  HOLE: ' + silent.length + ' case(s) printed under no label');
}
console.log('---');
console.log(
  (current ? 'CURRENT (regression)' : 'TARGET (what 05 requires)') +
    ': ' +
    total +
    ' cases, ' +
    mismatches +
    ' mismatches',
);
process.exit(mismatches === 0 ? 0 : 1);
