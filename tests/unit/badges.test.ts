import { describe, expect, it } from 'vitest';
import { planBadges } from '@/modules/catalog/badges';

/** The catalogue's badge rule: state first, drafts collapsed when a whole chapter shares
 *  the state, and the collapse driven by the lessons themselves. */

const draft = { published: false, state: null, sample: false } as const;

describe('the badge rule', () => {
  it('collapses a chapter where nothing is published', () => {
    const plan = planBadges([draft, draft, draft]);
    expect(plan.chapterAllDrafts).toBe(true);
    expect(plan.rows.every((row) => row.draft === false)).toBe(true);
  });

  it('stops speaking for the rows the moment one lesson is published', () => {
    const plan = planBadges([{ ...draft, published: true }, draft]);
    expect(plan.chapterAllDrafts).toBe(false);
    expect(plan.rows.map((row) => row.draft)).toEqual([false, true]);
  });

  it('keeps the reader state on the row, whichever the draft state', () => {
    const plan = planBadges([{ ...draft, state: 'completed' }, draft]);
    expect(plan.rows[0]?.state).toBe('completed');
    expect(plan.rows[1]?.state).toBeNull();
  });

  it('says nothing about an empty chapter', () => {
    expect(planBadges([]).chapterAllDrafts).toBe(false);
  });

  it('still marks a sample, published or not', () => {
    const plan = planBadges([{ published: true, state: null, sample: true }]);
    expect(plan.rows[0]?.sample).toBe(true);
  });
});
