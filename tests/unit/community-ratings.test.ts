/** The rating rule ref 10 states as an acceptance line: no public stars under a minimum number of votes.
 *  Pure, so the threshold is tested at itself, below it and above it. */
import { describe, expect, it } from 'vitest';
import { MIN_VOTES, ratingRefusal, ratingSummary } from '@/modules/community/ratings';

const rows = (stars: number[], useful: boolean[] = [], stuck: (string | null)[] = []) =>
  stars.map((value, index) => ({
    stars: value,
    useful: useful[index] ?? true,
    stuckStepId: stuck[index] ?? null,
  }));

describe('a lesson rating', () => {
  it('shows no number at all below the minimum', () => {
    const summary = ratingSummary(rows([5, 4, 1, 2]));
    expect(summary.count).toBe(4);
    expect(summary.averageStars).toBeNull();
    expect(summary.usefulPercent).toBeNull();
    expect(summary.stuckStepId).toBeNull();
  });

  it('shows the average at the minimum, and no earlier', () => {
    expect(ratingSummary(rows([5, 4, 3, 2, 1])).averageStars).toBe(3);
    expect(ratingSummary(rows([5, 5, 5, 5])).averageStars).toBeNull();
  });

  it('rounds to one decimal place', () => {
    expect(ratingSummary(rows([5, 4, 4, 5, 3])).averageStars).toBe(4.2);
  });

  it('reports the share who said it helped, as a whole percent', () => {
    const summary = ratingSummary(rows([4, 4, 4, 4, 4], [true, true, false, true, false]));
    expect(summary.usefulPercent).toBe(60);
  });

  it('names the step most people got stuck on, once there are enough votes', () => {
    const summary = ratingSummary(
      rows([3, 3, 4, 4, 5], [true, true, true, true, true], ['step-a', 'step-b', 'step-b', 'step-b', null]),
    );
    expect(summary.stuckStepId).toBe('step-b');
  });

  it('says nothing about where people got stuck when nobody named a step', () => {
    expect(ratingSummary(rows([4, 4, 4, 4, 4])).stuckStepId).toBeNull();
  });

  it('keeps the minimum where the specification put it', () => {
    expect(MIN_VOTES).toBe(5);
  });
});

describe('a rating being saved', () => {
  it('needs a signed-in person', () => {
    expect(ratingRefusal({ stars: 4, signedIn: false })).toBe('not-signed-in');
  });

  it('keeps the stars between one and five, whole numbers only', () => {
    expect(ratingRefusal({ stars: 0, signedIn: true })).toBe('stars-range');
    expect(ratingRefusal({ stars: 6, signedIn: true })).toBe('stars-range');
    expect(ratingRefusal({ stars: 3.5, signedIn: true })).toBe('stars-range');
    expect(ratingRefusal({ stars: 3, signedIn: true })).toBeNull();
  });
});
