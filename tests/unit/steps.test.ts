import { describe, expect, it } from 'vitest';
import {
  assignStepIds,
  explicitId,
  normalizeTitle,
  stripExplicitId,
  titleHash,
} from '@/modules/lessons/steps';

const step = (title: string, id?: string) => ({ title, ...(id ? { id } : {}) });

describe('assignStepIds', () => {
  it('assigns a stable id derived from the title on a first import', () => {
    const first = assignStepIds([step('أنشئ المجلدات الثلاثة'), step('انقل ما تعمل عليه الآن')], []);
    expect(first[0]?.id).toBe(titleHash('أنشئ المجلدات الثلاثة'));
    expect(first[1]?.id).not.toBe(first[0]?.id);
  });

  it('gives the same ids on a second import of the same file', () => {
    const source = [step('أنشئ المجلدات'), step('انقل الملفات')];
    const first = assignStepIds(source, []);
    expect(assignStepIds(source, first)).toEqual(first);
  });

  it('does not renumber a surviving step when one title changes in place', () => {
    const first = assignStepIds([step('أنشئ المجلدات'), step('انقل الملفات'), step('صوّر النتيجة')], []);
    const renamed = assignStepIds(
      [step('أنشئ المجلدات'), step('انقل الملفات إلى جارٍ'), step('صوّر النتيجة')],
      first,
    );
    expect(renamed[0]?.id).toBe(first[0]?.id);
    expect(renamed[1]?.id).toBe(first[1]?.id);
    expect(renamed[2]?.id).toBe(first[2]?.id);
  });

  it('keeps identity by title when a step moves', () => {
    const first = assignStepIds([step('أنشئ المجلدات'), step('انقل الملفات'), step('صوّر النتيجة')], []);
    const reordered = assignStepIds([step('صوّر النتيجة'), step('أنشئ المجلدات')], first);
    expect(reordered[0]?.id).toBe(first[2]?.id);
    expect(reordered[1]?.id).toBe(first[0]?.id);
  });

  it('takes an explicit id over a derived one, and strips it from the title', () => {
    const assigned = assignStepIds([step('أنشئ المجلدات {#step-create}')], []);
    expect(assigned[0]?.id).toBe('step-create');
    expect(assigned[0]?.title).toBe('أنشئ المجلدات');
  });

  it('keeps an explicit id even when the title changed', () => {
    const first = assignStepIds([step('افتح الملف {#step-open}')], []);
    const second = assignStepIds([step('افتح ملفك الحالي {#step-open}')], first);
    expect(second[0]?.id).toBe('step-open');
  });

  it('never hands the same id to two steps', () => {
    const assigned = assignStepIds([step('افعل الشيء {#same}'), step('افعل الشيء {#same}')], []);
    expect(assigned[0]?.id).toBe('same');
    expect(assigned[1]?.id).not.toBe('same');
  });

  it('treats two identical titles in one file as two steps', () => {
    const assigned = assignStepIds([step('صوّر النتيجة'), step('صوّر النتيجة')], []);
    expect(assigned[0]?.id).not.toBe(assigned[1]?.id);
  });

  it('gives a new step a new id without disturbing the others', () => {
    const first = assignStepIds([step('أولاً'), step('ثانياً')], []);
    const grown = assignStepIds([step('أولاً'), step('ثانياً'), step('ثالثاً')], first);
    expect(grown[0]?.id).toBe(first[0]?.id);
    expect(grown[1]?.id).toBe(first[1]?.id);
    expect(grown[2]?.id).toBe(titleHash('ثالثاً'));
  });

  it('keeps every surviving id through a title change plus a new step plus a removal', () => {
    const first = assignStepIds([step('أولاً'), step('ثانياً'), step('ثالثاً')], []);
    const next = assignStepIds([step('أولاً'), step('ثانياً بعد التعديل'), step('رابعاً')], first);
    expect(next[0]?.id).toBe(first[0]?.id);
    expect(next[1]?.id).toBe(first[1]?.id);
    expect(next[2]?.id).toBe(titleHash('رابعاً'));
  });
});

describe('title helpers', () => {
  it('normalises the Arabic that spelling varies on', () => {
    expect(normalizeTitle('أنشئ المجلدات الثلاثة')).toBe(normalizeTitle('انشي المجلدات الثلاثه'));
  });

  it('reads and strips an explicit id', () => {
    expect(explicitId('افتح الملف {#step-open}')).toBe('step-open');
    expect(stripExplicitId('افتح الملف {#step-open}')).toBe('افتح الملف');
  });
});
