/**
 * Where a save's time goes, in phases, against a real database.
 *
 * Written because "the save took 25 seconds" is not a diagnosis. A save is four things: lint, build,
 * the import (which writes a version and its steps), and the revision row. The page render that
 * follows the redirect is a fifth, and it is not in this file - it is the difference between what
 * this prints and what the browser's press timer prints.
 *
 *   npx tsx scripts/measure-save.ts [file] [runs]
 */
import './load-env.ts';
import { readFileSync } from 'node:fs';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { lintLesson } from '../src/content/lmd/lint.ts';
import { recordRevision } from '../src/modules/content/revisions.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const path = process.argv[2] ?? 'content/lessons/start-here/start-01-six-tasks.md';
const runs = Number(process.argv[3] ?? 3);
const source = readFileSync(path, 'utf8');

const phases: { lint: number[]; build: number[]; import: number[]; revision: number[] } = {
  lint: [],
  build: [],
  import: [],
  revision: [],
};

for (let run = 0; run < runs; run += 1) {
  let t = performance.now();
  const issues = lintLesson(source);
  phases.lint.push(performance.now() - t);
  if (issues.some((issue) => issue.severity === 'error')) throw new Error('the file does not lint');

  t = performance.now();
  const built = buildLesson(source);
  phases.build.push(performance.now() - t);
  if (!built.frontmatter || !built.lesson) throw new Error('the file does not build');

  // Each run writes a new version, which is what a save does: the import is the expensive half.
  t = performance.now();
  const outcome = await importLesson(built.frontmatter, built.lesson, {
    source,
    createdBy: 'measure',
    changeNote: `measurement run ${run + 1}`,
  });
  phases.import.push(performance.now() - t);

  t = performance.now();
  await recordRevision(outcome.lessonId, source, 'measure');
  phases.revision.push(performance.now() - t);
}

const round = (values: number[]): string => values.map((value) => `${value.toFixed(0)}ms`).join(', ');

console.log(`measure-save: ${path}, ${runs} runs`);
console.log(`  lint      ${round(phases.lint)}`);
console.log(`  build     ${round(phases.build)}`);
console.log(`  import    ${round(phases.import)}`);
console.log(`  revision  ${round(phases.revision)}`);
const total = (values: number[]): number => values.reduce((sum, value) => sum + value, 0);
console.log(
  `  action total per run: ${(
    (total(phases.lint) + total(phases.build) + total(phases.import) + total(phases.revision)) / runs
  ).toFixed(0)}ms`,
);
process.exit(0);
