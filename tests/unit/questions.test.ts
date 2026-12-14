import { describe, expect, it } from 'vitest';
import { markAnswer, markNumeric, markShort, parseNumber } from '@/modules/assessment/questions';

/** The seven types, marked on the server. Each case is a right answer and a wrong one, because a
 *  marker that only says yes is a marker nobody has tested. */
describe('marking the seven question types', () => {
  it('single choice', () => {
    const question = { kind: 'single', options: ['أ', 'ب', 'ج'], answer: 1 } as const;
    expect(markAnswer(question, { kind: 'single', chosen: 1 }).correct).toBe(true);
    expect(markAnswer(question, { kind: 'single', chosen: 2 })).toEqual({ correct: false, expected: 'ب' });
  });

  it('multiple choice, in any order, with no partial credit', () => {
    const question = { kind: 'multiple', options: ['أ', 'ب', 'ج'], answers: [0, 2] } as const;
    expect(markAnswer(question, { kind: 'multiple', chosen: [2, 0] }).correct).toBe(true);
    expect(markAnswer(question, { kind: 'multiple', chosen: [0] }).correct).toBe(false);
    expect(markAnswer(question, { kind: 'multiple', chosen: [0, 1, 2] }).correct).toBe(false);
  });

  it('true or false', () => {
    const question = { kind: 'true-false', answer: true } as const;
    expect(markAnswer(question, { kind: 'true-false', chosen: true }).correct).toBe(true);
    expect(markAnswer(question, { kind: 'true-false', chosen: false }).correct).toBe(false);
  });

  it('short answer, through the Arabic normaliser', () => {
    const question = { kind: 'short', accepted: ['مدرسة', 'المدرسة'] } as const;
    expect(markShort(question, 'مدرسه').correct).toBe(true);
    expect(markShort(question, 'مَدْرَسَة').correct).toBe(true);
    expect(markShort(question, 'جامعة').correct).toBe(false);
  });

  it('ordering', () => {
    const question = { kind: 'order', items: ['أ', 'ب', 'ج'] } as const;
    expect(markAnswer(question, { kind: 'order', order: [0, 1, 2] }).correct).toBe(true);
    expect(markAnswer(question, { kind: 'order', order: [1, 0, 2] }).correct).toBe(false);
  });

  it('matching', () => {
    const question = {
      kind: 'match',
      pairs: [
        { left: 'أ', right: '1' },
        { left: 'ب', right: '2' },
      ],
    } as const;
    expect(
      markAnswer(question, {
        kind: 'match',
        pairs: [
          { left: 0, right: 0 },
          { left: 1, right: 1 },
        ],
      }).correct,
    ).toBe(true);
    expect(
      markAnswer(question, {
        kind: 'match',
        pairs: [
          { left: 0, right: 1 },
          { left: 1, right: 0 },
        ],
      }).correct,
    ).toBe(false);
  });

  it('numeric, with Arabic-Indic digits and a tolerance', () => {
    expect(parseNumber('٣')).toBe(3);
    expect(parseNumber('١٢٫٥')).toBe(12.5);
    expect(parseNumber('abc')).toBeNull();
    expect(markNumeric({ kind: 'numeric', answer: 3 }, '٣').correct).toBe(true);
    expect(markNumeric({ kind: 'numeric', answer: 3 }, '4').correct).toBe(false);
    expect(markNumeric({ kind: 'numeric', answer: 3.14, tolerance: 0.01 }, '3.145').correct).toBe(true);
    expect(markNumeric({ kind: 'numeric', answer: 3 }, 'abc')).toEqual({ correct: false, expected: '3' });
  });

  it('refuses a question and an answer of different kinds', () => {
    expect(() =>
      markAnswer({ kind: 'single', options: ['أ'], answer: 0 }, { kind: 'short', text: 'أ' }),
    ).toThrow(/disagree/);
  });
});
