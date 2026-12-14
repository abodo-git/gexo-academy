/**
 * Import LMD lesson files into the catalog. One line per file, and a bad file never
 * stops the batch: the report is the point, because the person importing is usually
 * looking at a folder of twenty.
 *
 *   npx tsx scripts/import-lessons.ts content/lessons
 *   npx tsx scripts/import-lessons.ts --change-note "first import" a.md b.md
 */
import './load-env.ts';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { lintLesson } from '../src/content/lmd/lint.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const argv = process.argv.slice(2);
const paths: string[] = [];
let changeNote: string | undefined;

for (let index = 0; index < argv.length; index += 1) {
  const arg = argv[index] ?? '';
  if (arg === '--change-note') {
    changeNote = argv[index + 1];
    index += 1;
  } else if (arg.startsWith('--')) {
    console.error('unknown option: ' + arg);
    process.exit(2);
  } else {
    paths.push(arg);
  }
}

if (paths.length === 0) {
  console.log('usage: npx tsx scripts/import-lessons.ts [--change-note "text"] <file-or-folder> ...');
  process.exit(2);
}

function collect(path: string): string[] {
  const stat = statSync(path);
  if (stat.isFile()) return path.endsWith('.md') ? [path] : [];
  return readdirSync(path)
    .sort()
    .flatMap((entry) => collect(join(path, entry)));
}

const files = paths.flatMap(collect);
if (files.length === 0) {
  console.log('no .md files found in: ' + paths.join(', '));
  process.exit(2);
}

let failed = 0;

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const issues = lintLesson(source);
  const errors = issues.filter((issue) => issue.severity === 'error');
  if (errors.length > 0) {
    failed += 1;
    console.log('FAILED  ' + file);
    for (const issue of errors)
      console.log('        line ' + issue.line + ': ' + issue.code + ' - ' + issue.message);
    continue;
  }

  const built = buildLesson(source);
  if (!built.frontmatter || !built.lesson) {
    failed += 1;
    const blocking = built.issues.filter((issue) => issue.severity === 'error');
    console.log('FAILED  ' + file + '  (cannot build a lesson from it)');
    for (const issue of blocking)
      console.log('        line ' + issue.line + ': ' + issue.code + ' - ' + issue.message);
    continue;
  }

  try {
    const outcome = await importLesson(built.frontmatter, built.lesson, {
      ...(changeNote ? { changeNote } : {}),
      source,
      createdBy: 'importer',
    });
    const kept = outcome.plan.steps.filter((step) => step.state === 'kept').length;
    const added = outcome.plan.steps.filter((step) => step.state === 'new').length;
    const label = outcome.isNewLesson ? 'created' : outcome.wrote ? 'updated' : 'same   ';
    const steps =
      'steps kept ' +
      kept +
      ', new ' +
      added +
      (outcome.plan.removed.length > 0 ? ', removed ' + outcome.plan.removed.length : '');
    console.log(
      'ok      ' +
        label.padEnd(8) +
        ('v' + outcome.version).padEnd(4) +
        built.frontmatter.track +
        '/' +
        built.frontmatter.chapter +
        '/' +
        outcome.slug +
        '  ' +
        steps,
    );
    for (const warning of issues.filter((issue) => issue.severity === 'warning')) {
      console.log('        warning line ' + warning.line + ': ' + warning.code + ' - ' + warning.message);
    }
  } catch (error) {
    failed += 1;
    console.log('FAILED  ' + file + '  ' + (error instanceof Error ? error.message : String(error)));
  }
}

console.log('---');
console.log(files.length + ' files, ' + (files.length - failed) + ' imported, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
