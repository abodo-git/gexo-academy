import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseLmd, sectionOf } from '@/content/lmd/parse';

const CASES = join(process.cwd(), 'tests/fixtures/lint-corpus/lint-corpus/cases');
const read = (name: string): string => readFileSync(join(CASES, name), 'utf8');

describe('parseLmd', () => {
  it('reads the baseline: frontmatter, four sections, no issues', () => {
    const lesson = parseLmd(read('00-baseline.md'));
    expect(lesson.issues).toEqual([]);
    expect(lesson.hasFrontmatter).toBe(true);
    expect(lesson.frontmatterClosed).toBe(true);
    expect(lesson.sections.map((section) => section.name)).toEqual(['اقرأ', 'نفّذ', 'أثبت', 'تحقّق']);
    expect(lesson.frontmatter).toMatchObject({ id: 'test-lesson', access: 'free', order: 1 });
  });

  it('reports a missing frontmatter instead of guessing', () => {
    const lesson = parseLmd(read('D5-no-frontmatter.md'));
    expect(lesson.issues.some((issue) => issue.code === 'frontmatter-missing')).toBe(true);
  });

  it('reports a missing section and still parses the rest', () => {
    const lesson = parseLmd(read('D4-missing-section.md'));
    expect(lesson.issues.some((issue) => issue.code === 'section-missing')).toBe(true);
    expect(lesson.sections.length).toBeGreaterThan(0);
  });

  it('reports sections out of order', () => {
    const lesson = parseLmd(read('D3-sections-out-of-order.md'));
    expect(lesson.issues.some((issue) => issue.code === 'section-order')).toBe(true);
  });

  it('reports a duplicate section instead of merging it', () => {
    const lesson = parseLmd(read('A10-two-proofs.md'));
    expect(lesson.issues.some((issue) => issue.code === 'section-duplicate')).toBe(true);
  });

  it('parses an unknown block as a directive with its own name', () => {
    const lesson = parseLmd(read('C5-unknown-block.md'));
    expect(lesson.directives.some((directive) => directive.name === 'evil-widget')).toBe(true);
  });

  it('does not treat :::nowhere as the now block', () => {
    const lesson = parseLmd(read('C2-now-prefix.md'));
    expect(sectionOf(lesson, 'اقرأ')).toBeDefined();
    expect(lesson.directives.map((directive) => directive.name)).toContain('nowhere');
    expect(lesson.directives.map((directive) => directive.name)).not.toContain('now');
  });

  it('keeps the line number of a directive', () => {
    const lesson = parseLmd(read('00-baseline.md'));
    const now = lesson.directives.find((directive) => directive.name === 'now');
    expect(now?.line).toBeGreaterThan(10);
  });
});
