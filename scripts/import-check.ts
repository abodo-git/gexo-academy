/**
 * The importer against a real database, twice.
 *
 * The unit tests prove the plan; this proves the writing. It runs inside the
 * end-to-end gate, after migrations and seed, because "the importer works" is a
 * claim about rows, and a claim about rows needs a database.
 */
import './load-env.ts';
import { readFileSync } from 'node:fs';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { lintLesson } from '../src/content/lmd/lint.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const FILE = 'tests/fixtures/lessons/lesson-one.md';
const source = readFileSync(FILE, 'utf8');

const problems: string[] = [];

const lint = lintLesson(source).filter((issue) => issue.severity === 'error');
if (lint.length > 0) problems.push('fixture does not lint: ' + lint.map((issue) => issue.code).join(', '));

const built = buildLesson(source);
if (!built.frontmatter || !built.lesson) problems.push('fixture does not build into a lesson');

if (problems.length === 0 && built.frontmatter && built.lesson) {
  const first = await importLesson(built.frontmatter, built.lesson);
  const firstIds = first.plan.content.do.steps.map((step) => step.id);
  if (firstIds.some((id) => !id)) problems.push('a step came back without an id');

  const second = await importLesson(built.frontmatter, built.lesson);
  const secondIds = second.plan.content.do.steps.map((step) => step.id);

  if (second.wrote) problems.push('the second import wrote a version; importing twice must change nothing');
  if (second.version !== first.version) problems.push('the second import changed the version number');
  if (JSON.stringify(secondIds) !== JSON.stringify(firstIds)) {
    problems.push(
      'the second import renumbered a step: ' + firstIds.join(',') + ' -> ' + secondIds.join(','),
    );
  }
  if (second.lessonId !== first.lessonId) problems.push('the second import created a second lesson row');
  console.log('import check: ' + firstIds.length + ' steps, ids stable across two imports');
}

if (problems.length > 0) {
  for (const problem of problems) console.error('FAILED  ' + problem);
  process.exit(1);
}

console.log('import check ok');
process.exit(0);
