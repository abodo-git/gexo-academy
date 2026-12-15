/**
 * `hotspot`: points on a stored image that explain themselves.
 *
 * What an author can get wrong is what the lint refuses: a point off the picture, a point with no name
 * or no explanation, and a block with no points at all. Each of those renders as something that looks
 * finished, which is why none of them is a warning.
 */
import { describe, expect, it } from 'vitest';
import { refusalReason } from '@/content/blocks/registry';
import { Hotspot } from '@/content/blocks/schema';
import { buildLesson } from '@/content/lmd/lesson';
import { lintLesson } from '@/content/lmd/lint';

const frontmatter = `---
id: zz-unit-hotspot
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

describe('the hotspot block', () => {
  it('reads one spot per body line, with numbers for the coordinates', () => {
    const built = buildLesson(
      lessonWith(
        ':::hotspot{assetId=screen}\n- x=12 y=40 | الزر | يفتح القائمة.\n- x=80.5 y=10 | الشعار | يعود للرئيسية.\n:::',
      ),
    );
    expect(built.issues).toEqual([]);
    expect(built.lesson?.read.blocks).toContainEqual({
      type: 'hotspot',
      assetId: 'screen',
      spots: [
        { x: 12, y: 40, title: 'الزر', body: 'يفتح القائمة.' },
        { x: 80.5, y: 10, title: 'الشعار', body: 'يعود للرئيسية.' },
      ],
    });
  });

  it('refuses a point outside the picture', () => {
    const codes = lintLesson(
      lessonWith(':::hotspot{assetId=screen}\n- x=120 y=40 | الزر | يفتح القائمة.\n:::'),
    ).map((issue) => issue.code);
    expect(codes).toContain('hotspot-off-image');
  });

  it('refuses a point with no explanation', () => {
    const codes = lintLesson(lessonWith(':::hotspot{assetId=screen}\n- x=12 y=40 | الزر |\n:::')).map(
      (issue) => issue.code,
    );
    expect(codes).toContain('hotspot-no-spots');
  });

  it('refuses a block with no points', () => {
    const codes = lintLesson(lessonWith(':::hotspot{assetId=screen}\n:::')).map((issue) => issue.code);
    expect(codes).toContain('hotspot-no-spots');
  });

  it('is no longer refused as a block that does not ship', () => {
    expect(refusalReason('hotspot')).not.toContain('not in the first version');
    expect(
      Hotspot.safeParse({
        type: 'hotspot',
        assetId: 'screen',
        spots: [{ x: 1, y: 2, title: 't', body: 'b' }],
      }).success,
    ).toBe(true);
  });
});
