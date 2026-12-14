import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildLesson } from '@/content/lmd/lesson';
import { lintLesson } from '@/content/lmd/lint';

/** A file saved on Windows, or a textarea submitting a form, arrives with CRLF. The
 *  parser read every line with a trailing \r, so YAML turned `sample: true` into the
 *  string "true" and a save from the editor was refused with an error naming the field
 *  instead of the line ending. Both spellings have to mean the same document. */

const source = readFileSync('content/lessons/start-03-calendar-sessions.md', 'utf8');

describe('a lesson written with CRLF line endings', () => {
  it('builds the same object as the LF original', () => {
    const lf = buildLesson(source);
    const crlf = buildLesson(source.replace(/\n/g, '\r\n'));
    expect(crlf.issues.filter((issue) => issue.severity === 'error')).toEqual([]);
    expect(crlf.frontmatter).toEqual(lf.frontmatter);
    expect(crlf.lesson).toEqual(lf.lesson);
  });

  it('lints as clean as the LF original', () => {
    const errors = (text: string) => lintLesson(text).filter((issue) => issue.severity === 'error');
    expect(errors(source)).toEqual([]);
    expect(errors(source.replace(/\n/g, '\r\n'))).toEqual([]);
  });

  it('still refuses a document that is wrong for a real reason', () => {
    const broken = source.replace(/^id:.*$/m, '').replace(/\n/g, '\r\n');
    expect(buildLesson(broken).issues.some((issue) => issue.severity === 'error')).toBe(true);
  });
});
