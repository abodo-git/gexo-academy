/**
 * The lesson linter as a command: the same lintLesson, one line per file, and a
 * non-zero exit when anything failed. A thin wrapper, no rules of its own.
 *
 *   npx tsx scripts/lint-lesson.ts lessons/*.md
 *   npx tsx scripts/lint-lesson.ts --hype-words "كلمة,كلمة" lessons/*.md
 */
import { readFileSync } from 'node:fs';
import { formatReport, type LintOptions, lintFiles } from '../src/content/lmd/lint.ts';

const argv = process.argv.slice(2);
let hype: readonly string[] | undefined;
const files: string[] = [];

for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index] ?? '';
  if (arg === '--hype-words') {
    hype = (argv[index + 1] ?? '')
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean);
    index += 1;
  } else if (arg.startsWith('--hype-words=')) {
    hype = arg
      .slice('--hype-words='.length)
      .split(',')
      .map((word) => word.trim())
      .filter(Boolean);
  } else if (arg.startsWith('--')) {
    console.error('unknown option: ' + arg);
    process.exit(2);
  } else {
    files.push(arg);
  }
}

if (files.length === 0) {
  console.log('usage: npx tsx scripts/lint-lesson.ts [--hype-words "word,word"] <file.md> ...');
  process.exit(2);
}

const options: LintOptions = hype ? { hype } : {};
const reports = lintFiles(
  files.map((file) => ({ file, source: readFileSync(file, 'utf8') })),
  options,
);

for (const report of reports) console.log(formatReport(report));

const failed = reports.filter((report) => report.errors > 0).length;
console.log('---');
console.log(files.length + ' files, ' + failed + ' with errors');
process.exit(failed > 0 ? 1 : 0);
