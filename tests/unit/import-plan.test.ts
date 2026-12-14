import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/content/lesson/schema';
import { buildLesson } from '@/content/lmd/lesson';
import { type ExistingVersion, planImport } from '@/modules/lessons/import-plan';

function lessonOf(stepTitles: readonly string[]): Lesson {
  const body = stepTitles.map((title) => '### ' + title + '\nافعل شيئًا.').join('\n\n');
  const source = [
    '---',
    'id: test-lesson',
    'title: درس اختباري',
    'track: tools',
    'chapter: organize',
    'order: 1',
    'minutes: 4',
    'access: free',
    'skills: [file-organization]',
    'summary: ملخص قصير.',
    '---',
    '',
    '## اقرأ',
    '',
    ':::now',
    'افتح مجلدك.',
    ':::',
    '',
    'نص قصير.',
    '',
    '## نفّذ',
    '',
    body,
    '',
    '## أثبت',
    '',
    ':::proof{kind=screenshot review=manual}',
    'أرسل لقطة.',
    '- [ ] معيار',
    '',
    '## تحقّق',
    '',
    '- أنجزتها إذا أ.',
    '- أنجزتها إذا ب.',
    '- أنجزتها إذا ج.',
    '',
  ].join('\n');
  const built = buildLesson(source);
  if (!built.lesson)
    throw new Error('fixture does not build: ' + built.issues.map((issue) => issue.code).join(','));
  return built.lesson;
}

describe('planImport', () => {
  it('starts a new lesson at version 1 with every step new', () => {
    const plan = planImport(lessonOf(['أنشئ المجلد']), null);
    expect(plan.isNewLesson).toBe(true);
    expect(plan.version).toBe(1);
    expect(plan.writeVersion).toBe(true);
    expect(plan.steps.map((step) => step.state)).toEqual(['new']);
  });

  it('writes a version when only the title changed, because the title is part of the version', () => {
    const first = planImport(lessonOf(['أنشئ المجلد']), null);
    const existing: ExistingVersion = { version: 1, content: first.content, current: false };
    const retitled = planImport(
      { ...lessonOf(['أنشئ المجلد']), title: 'درس اختباري بعنوان جديد' },
      { versions: [existing] },
    );
    expect(retitled.writeVersion).toBe(true);
    // An unpublished draft is rewritten in place: the title change replaces the draft's
    // version rather than stacking a second one, which is the same rule the importer uses.
    expect(retitled.version).toBe(1);
    expect(retitled.content.title).toBe('درس اختباري بعنوان جديد');
  });

  it('changes nothing on the second import of the same file', () => {
    const first = planImport(lessonOf(['أنشئ المجلد']), null);
    const existing: ExistingVersion = { version: 1, content: first.content, current: false };
    const second = planImport(lessonOf(['أنشئ المجلد']), { versions: [existing] });
    expect(second.writeVersion).toBe(false);
    expect(second.version).toBe(1);
    expect(second.content.do.steps.map((step) => step.id)).toEqual(
      first.content.do.steps.map((step) => step.id),
    );
  });

  it('keeps the id of a step whose title was renamed in place', () => {
    const first = planImport(lessonOf(['أنشئ المجلد']), null);
    const second = planImport(lessonOf(['أنشئ المجلد الجديد']), {
      versions: [{ version: 1, content: first.content, current: false }],
    });
    expect(second.steps[0]?.state).toBe('kept');
    expect(second.steps[0]?.id).toBe(first.content.do.steps[0]?.id);
  });

  it('gives a new step a new id and renumbers nothing when one is inserted', () => {
    const first = planImport(lessonOf(['أنشئ المجلد', 'انقل الملف']), null);
    const ids = first.content.do.steps.map((step) => step.id);
    const second = planImport(lessonOf(['افتح البرنامج', 'أنشئ المجلد', 'انقل الملف']), {
      versions: [{ version: 1, content: first.content, current: false }],
    });
    expect(second.steps.map((step) => step.state)).toEqual(['new', 'kept', 'kept']);
    expect(second.content.do.steps.slice(1).map((step) => step.id)).toEqual(ids);
    expect(second.content.do.steps[0]?.id).not.toBe(ids[0]);
  });

  it('does not hand a removed step id to a different step at the same position', () => {
    const first = planImport(lessonOf(['أنشئ المجلد', 'انقل الملف']), null);
    const removedId = first.content.do.steps[1]?.id;
    const second = planImport(lessonOf(['أنشئ المجلد', 'شارك الرابط']), {
      versions: [{ version: 1, content: first.content, current: false }],
    });
    expect(second.content.do.steps[1]?.id).not.toBe(removedId);
    expect(second.removed.map((step) => step.id)).toEqual([removedId]);
  });

  it('keeps the id of a step that was renamed and moved at the same time', () => {
    const first = planImport(lessonOf(['أنشئ المجلد', 'انقل الملفات']), null);
    const ids = first.content.do.steps.map((step) => step.id);
    const second = planImport(lessonOf(['افتح البرنامج', 'أنشئ المجلد', 'انقل الملفات إلى المجلد']), {
      versions: [{ version: 1, content: first.content, current: false }],
    });
    expect(second.steps.map((step) => step.state)).toEqual(['new', 'kept', 'kept']);
    expect(second.content.do.steps[1]?.id).toBe(ids[0]);
    expect(second.content.do.steps[2]?.id).toBe(ids[1]);
    expect(second.removed).toEqual([]);
  });

  it('opens a new version when the newest one is published, keeping step ids', () => {
    const first = planImport(lessonOf(['أنشئ المجلد']), null);
    const second = planImport(lessonOf(['أنشئ المجلد', 'انقل الملف']), {
      versions: [{ version: 3, content: first.content, current: true }],
    });
    expect(second.version).toBe(4);
    expect(second.writeVersion).toBe(true);
    expect(second.steps[0]?.state).toBe('kept');
  });
});
