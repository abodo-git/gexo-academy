/**
 * The lesson linter as a command: the same lintLesson, one line per file, and a
 * non-zero exit when anything failed. A thin wrapper, no rules of its own.
 *
 *   npx tsx scripts/lint-lesson.ts lessons/*.md
 */
import { readFileSync } from 'node:fs';
import { formatReport, lintFiles } from '../src/content/lmd/lint.ts';

const files = process.argv.slice(2);
if (files.length === 0) {
  console.log('usage: npx tsx scripts/lint-lesson.ts <file.md> [more.md ...]');
  process.exit(2);
}

const reports = lintFiles(files.map((file) => ({ file, source: readFileSync(file, 'utf8') })));

for (const report of reports) console.log(formatReport(report));

const failed = reports.filter((report) => report.errors > 0).length;
console.log('---');
console.log(files.length + ' files, ' + failed + ' with errors');
process.exit(failed > 0 ? 1 : 0);
