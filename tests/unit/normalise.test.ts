import { describe, expect, it } from 'vitest';
import { normaliseArabic, sameAnswer } from '@/content/lmd/normalise';

/** The three cases the specification names - hamza, tashkeel, taa marbuta - plus the ones a
 *  keyboard produces by itself. Each pair here is one a learner would call the same answer. */
describe('normaliseArabic', () => {
  it('drops tashkeel', () => {
    expect(normaliseArabic('أَحْمَد')).toBe(normaliseArabic('احمد'));
    expect(normaliseArabic('مُحَمَّد')).toBe('محمد');
  });

  it('treats the alef forms as one', () => {
    expect(sameAnswer('أحمد', 'احمد')).toBe(true);
    expect(sameAnswer('إبراهيم', 'ابراهيم')).toBe(true);
    expect(sameAnswer('آمن', 'امن')).toBe(true);
    expect(sameAnswer('ٱستمع', 'استمع')).toBe(true);
  });

  it('treats taa marbuta and haa as one', () => {
    expect(sameAnswer('مدرسة', 'مدرسه')).toBe(true);
  });

  it('treats alef maqsura and yaa as one', () => {
    expect(sameAnswer('على', 'علي')).toBe(true);
  });

  it('drops the tatweel and collapses spaces', () => {
    expect(normaliseArabic('مـــدرسة')).toBe('مدرسه');
    expect(normaliseArabic('  هدف   واحد ')).toBe('هدف واحد');
  });

  it('does not call two different answers the same', () => {
    expect(sameAnswer('هدف', 'وسيلة')).toBe(false);
    // Digits are not touched here: 3 and ٣ are compared where numbers are compared.
    expect(sameAnswer('3 أهداف', '٣ أهداف')).toBe(false);
  });
});
