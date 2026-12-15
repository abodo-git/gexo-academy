/**
 * `compare`: two stored images and a handle between them.
 *
 * The block ships now that the asset pipeline exists, so what it needs is what an author can get
 * wrong: the same key on both sides (a slider that slides between one picture and itself), or a side
 * with no name (two anonymous images, which is not a comparison). Both are lint errors, not warnings:
 * the lesson looks finished either way, which is exactly why it has to be refused.
 */
import { describe, expect, it } from 'vitest';
import { refusalReason } from '@/content/blocks/registry';
import { Compare } from '@/content/blocks/schema';
import { buildLesson } from '@/content/lmd/lesson';
import { lintLesson } from '@/content/lmd/lint';

const frontmatter = `---
id: zz-unit-compare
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

describe('the compare block', () => {
  it('parses two keys and two labels out of the directive', () => {
    const built = buildLesson(
      lessonWith(
        ':::compare{beforeAssetId=screen-before afterAssetId=screen-after beforeLabel="قبل" afterLabel="بعد"}\n:::',
      ),
    );
    expect(built.issues).toEqual([]);
    expect(built.lesson?.read.blocks).toContainEqual({
      type: 'compare',
      beforeAssetId: 'screen-before',
      afterAssetId: 'screen-after',
      beforeLabel: 'قبل',
      afterLabel: 'بعد',
    });
  });

  it('refuses the same key on both sides', () => {
    const codes = lintLesson(
      lessonWith(
        ':::compare{beforeAssetId=screen afterAssetId=screen beforeLabel="قبل" afterLabel="بعد"}\n:::',
      ),
    ).map((issue) => issue.code);
    expect(codes).toContain('compare-same-key');
  });

  it('refuses a side with no name', () => {
    const codes = lintLesson(
      lessonWith(':::compare{beforeAssetId=a-one afterAssetId=a-two beforeLabel="قبل"}\n:::'),
    ).map((issue) => issue.code);
    expect(codes).toContain('compare-no-label');
  });

  it('is no longer refused as a block that does not ship', () => {
    expect(refusalReason('compare')).not.toContain('not in the first version');
    expect(
      Compare.safeParse({
        type: 'compare',
        beforeAssetId: 'a',
        afterAssetId: 'b',
        beforeLabel: 'x',
        afterLabel: 'y',
      }).success,
    ).toBe(true);
  });
});
