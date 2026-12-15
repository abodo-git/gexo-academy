/** What the poster says: the lesson's own words, three criteria at most, and nothing invented. */
import { describe, expect, it } from 'vitest';
import { POSTER_SIZE, posterOf } from '@/modules/seo/summary-poster';

const facts = {
  title: '  اكتب هدفك بجملة فيها رقم وموعد  ',
  summary: ' هدف واحد، بجملة واحدة، فيها فعل ورقم وموعد. ',
  trackTitle: ' ابدأ من هنا ',
  criteria: ['أنجزتها إذا كتبت فعلًا', 'أنجزتها إذا وضعت رقمًا', 'أنجزتها إذا وضعت موعدًا', 'رابعة لا تُطبع'],
  minutes: 8,
};

describe('a summary poster', () => {
  it('prints the lesson as it is, trimmed', () => {
    const poster = posterOf(facts);
    expect(poster.title).toBe('اكتب هدفك بجملة فيها رقم وموعد');
    expect(poster.summary).toBe('هدف واحد، بجملة واحدة، فيها فعل ورقم وموعد.');
    expect(poster.eyebrow).toBe('ابدأ من هنا');
    expect(poster.minutes).toBe(8);
  });

  it('keeps three criteria, because a poster that lists them all is a page', () => {
    expect(posterOf(facts).criteria).toHaveLength(3);
    expect(posterOf(facts).criteria[2]).toBe('أنجزتها إذا وضعت موعدًا');
  });

  it('drops an empty criterion instead of printing a bullet with nothing after it', () => {
    expect(posterOf({ ...facts, criteria: ['  ', 'أنجزتها إذا كتبت فعلًا'] }).criteria).toEqual([
      'أنجزتها إذا كتبت فعلًا',
    ]);
  });

  it('has one size, so the screenshot is the same shape every time', () => {
    expect(POSTER_SIZE).toEqual({ width: 1080, height: 1350 });
  });
});
