/** The vote rule: one value per person per answer, and three presses that have to end somewhere sensible. */
import { describe, expect, it } from 'vitest';
import { voteOutcome, voteRefusal } from '@/modules/community/votes';

describe('a vote', () => {
  it('is added when there was none', () => {
    expect(voteOutcome(null, 1)).toBe(1);
    expect(voteOutcome(null, -1)).toBe(-1);
  });

  it('is taken back by pressing the same direction again', () => {
    expect(voteOutcome(1, 1)).toBeNull();
    expect(voteOutcome(-1, -1)).toBeNull();
  });

  it('is flipped by pressing the other direction', () => {
    expect(voteOutcome(1, -1)).toBe(-1);
    expect(voteOutcome(-1, 1)).toBe(1);
  });
});

describe('who may vote', () => {
  it('needs a signed-in person', () => {
    expect(voteRefusal({ signedIn: false, isAuthor: false, value: 1 })).toBe('not-signed-in');
  });

  it('refuses the answer\u2019s own author, so a score cannot be raised by the person it describes', () => {
    expect(voteRefusal({ signedIn: true, isAuthor: true, value: 1 })).toBe('own-answer');
    expect(voteRefusal({ signedIn: true, isAuthor: false, value: 1 })).toBeNull();
  });

  it('refuses a value that is not a vote', () => {
    expect(voteRefusal({ signedIn: true, isAuthor: false, value: 0 })).toBe('bad-value');
    expect(voteRefusal({ signedIn: true, isAuthor: false, value: 2 })).toBe('bad-value');
  });
});
