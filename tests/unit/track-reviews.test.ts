/** A track review's rules: the stars keep the lesson threshold, the words do not, and one person is one
 *  review. Pure, so the boundaries cost nothing. */
import { describe, expect, it } from 'vitest';
import { MIN_VOTES } from '@/modules/community/ratings';
import { REVIEW_MAX, REVIEW_MIN, reviewRefusal, reviewSummary } from '@/modules/community/track-reviews';

describe('a track review', () => {
  it('needs a signed-in person', () => {
    expect(reviewRefusal({ signedIn: false, stars: 4, body: 'a'.repeat(REVIEW_MIN) })).toBe('not-signed-in');
  });

  it('keeps the stars between one and five, whole numbers only', () => {
    expect(reviewRefusal({ signedIn: true, stars: 0, body: 'a'.repeat(REVIEW_MIN) })).toBe('stars-range');
    expect(reviewRefusal({ signedIn: true, stars: 6, body: 'a'.repeat(REVIEW_MIN) })).toBe('stars-range');
    expect(reviewRefusal({ signedIn: true, stars: 3.5, body: 'a'.repeat(REVIEW_MIN) })).toBe('stars-range');
  });

  it('wants a real sentence, not a word', () => {
    expect(reviewRefusal({ signedIn: true, stars: 4, body: '   ' })).toBe('body-short');
    expect(reviewRefusal({ signedIn: true, stars: 4, body: 'a'.repeat(REVIEW_MIN - 1) })).toBe('body-short');
    expect(reviewRefusal({ signedIn: true, stars: 4, body: 'a'.repeat(REVIEW_MAX + 1) })).toBe('body-long');
    expect(reviewRefusal({ signedIn: true, stars: 4, body: 'a'.repeat(REVIEW_MIN) })).toBeNull();
  });

  it('withholds the average under the same minimum the lesson stars use', () => {
    const stars = (count: number): { stars: number }[] => Array.from({ length: count }, () => ({ stars: 5 }));
    expect(reviewSummary(stars(MIN_VOTES - 1)).averageStars).toBeNull();
    expect(reviewSummary(stars(MIN_VOTES)).averageStars).toBe(5);
    expect(reviewSummary(stars(MIN_VOTES - 1)).count).toBe(MIN_VOTES - 1);
  });

  it('rounds to one decimal place', () => {
    const rows = [{ stars: 5 }, { stars: 4 }, { stars: 4 }, { stars: 5 }, { stars: 3 }];
    expect(reviewSummary(rows).averageStars).toBe(4.2);
  });
});
