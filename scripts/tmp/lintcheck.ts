import { readFileSync } from 'node:fs';
import { buildLesson } from '../../src/content/lmd/lesson.ts';

const src = readFileSync('content/lessons/start-03-calendar-sessions.md', 'utf8');
for (const [label, text] of [
  ['original', src],
  ['edited', src.replace(/^title:.*$/m, 'title: التقويم، نسخة المحرّر')],
  ['crlf', src.replace(/\n/g, '\r\n')],
] as const) {
  const built = buildLesson(text);
  console.log(
    label,
    'errors:',
    built.issues.filter((i) => i.severity === 'error').map((i) => i.line + ':' + i.code + ' ' + i.message),
  );
}
