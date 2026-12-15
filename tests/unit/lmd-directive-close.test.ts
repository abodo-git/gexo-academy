/**
 * A directive that is never closed used to disappear quietly, and so did the block after it.
 *
 * The author wrote `:::image{...}` and then `:::now` without the `:::` between them; the parser
 * read `:::now` and its body as the image's body, the image rendered nothing, the :::now block was
 * gone, and `buildLesson` answered "does not build ()" - an empty list of reasons. Two guards come
 * out of that: the parser names the unclosed directive, and `buildLesson` names the pieces a lesson
 * is missing when nothing else was recorded.
 */
import { describe, expect, it } from 'vitest';
import { buildLesson } from '@/content/lmd/lesson';
import { parseLmd } from '@/content/lmd/parse';

const frontmatter = `---
id: zz-unit-directive
title: درس اختبار
track: test-fixtures
track_title: عيّنات الاختبار
chapter: unit
chapter_title: الاختبار
order: 1
minutes: 3
access: free
skills: [goal-setting]
summary: درس اختبار وحده لهذا الملف.
---
`;

const tail = `
## نفّذ

### افتحه
سطر واحد يكفي.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا.
- [ ] الملف مفتوح

## تحقّق

- أنجزتها إذا ظهر.
- أنجزتها إذا حُفظ.
- أنجزتها إذا بقي العدد.
`;

describe('an unclosed directive', () => {
  it('is reported instead of swallowing the block that follows it', () => {
    const source = `## اقرأ

:::image{assetId=cover alt="صورة"}
:::now
افتح المحرّر.
:::
`;
    const parsed = parseLmd(source);
    const unclosed = parsed.issues.find((issue) => issue.code === 'directive-unclosed');
    expect(unclosed?.severity).toBe('error');
    expect(unclosed?.message).toContain(':::image');
    expect(unclosed?.message).toContain(':::now');
    // The block after it is still its own directive, not body text.
    expect(parsed.directives.map((directive) => directive.name)).toEqual(['image', 'now']);
  });

  it('still builds the lesson when the directive is closed', () => {
    const source = `${frontmatter}
## اقرأ

:::image{assetId=cover alt="صورة العيّنة"}
:::

:::now
افتح المحرّر.
:::
${tail}`;
    const built = buildLesson(source);
    expect(built.issues).toEqual([]);
    expect(built.lesson?.read.blocks.map((block) => block.type)).toEqual(['image']);
  });
});

describe('a lesson that cannot be built', () => {
  it('names the piece that is missing instead of answering with no reasons', () => {
    const source = `${frontmatter}
## اقرأ

:::callout{tone=note}
لا يوجد :::now هنا.
:::
${tail}`;
    const built = buildLesson(source);
    expect(built.lesson).toBeNull();
    const incomplete = built.issues.find((issue) => issue.code === 'lesson-incomplete');
    expect(incomplete?.message).toContain(':::now');
  });
});
