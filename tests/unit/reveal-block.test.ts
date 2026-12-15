/** `reveal` holds blocks, and a reveal with nothing inside it is a button that does nothing.
 *
 *  The converter used to answer `blocks: []` for every reveal, so the schema refused it and the page
 *  showed «كتلة مشوّهة» for a block an author had written correctly. It now converts the nested
 *  directives through the same `attrsToBlock` a top-level block goes through - one converter, not two.
 */
import { describe, expect, it } from 'vitest';
import { buildLesson } from '@/content/lmd/lesson';
import { lintLesson } from '@/content/lmd/lint';

const frontmatter = `---
id: zz-unit-reveal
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

const lessonWith = (directive: string): string => `${frontmatter}
## اقرأ

${directive}

:::now
افتح المحرّر.
:::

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

describe('the reveal block', () => {
  it('carries the blocks written inside it', () => {
    const built = buildLesson(
      lessonWith(':::reveal{label="افتح التلميح"}\n::::callout{tone=tip}\nالتلميح داخل الإظهار.\n::::\n:::'),
    );
    expect(built.issues).toEqual([]);
    const reveal = built.lesson?.read.blocks.find((block) => block.type === 'reveal');
    expect(reveal).toEqual({
      type: 'reveal',
      label: 'افتح التلميح',
      blocks: [{ type: 'callout', tone: 'tip', text: 'التلميح داخل الإظهار.' }],
    });
  });

  it('refuses a reveal with nothing inside it, at its own line', () => {
    const issues = lintLesson(lessonWith(':::reveal{label="افتح التلميح"}\n:::'));
    const empty = issues.find((issue) => issue.code === 'reveal-empty');
    expect(empty?.severity).toBe('error');
  });

  it('refuses a block that cannot live inside one, by name', () => {
    const issues = lintLesson(
      lessonWith(':::reveal{label="افتح"}\n::::quiz-inline\nسؤال؟\n- [x] نعم\n::::\n:::'),
    );
    expect(issues.map((issue) => issue.code)).toContain('reveal-not-nestable');
  });
});
