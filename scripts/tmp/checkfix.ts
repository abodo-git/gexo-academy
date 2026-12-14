import { readFileSync } from 'node:fs';
import { buildLesson } from '../../src/content/lmd/lesson.ts';

const src = readFileSync('content/lessons/zz-publish-fixture.md', 'utf8');
const built = buildLesson(src);
console.log(
  'errors:',
  built.issues.filter((i) => i.severity === 'error'),
);
console.log(
  'warnings:',
  built.issues.filter((i) => i.severity === 'warning').map((i) => i.code),
);
console.log('built:', Boolean(built.lesson), built.lesson?.title);
