/** The poster's key: the lesson page and the generator have to agree on one string, or the image never appears. */
import { describe, expect, it } from 'vitest';
import { posterKey } from '@/modules/seo/summary-poster';

describe('a poster key', () => {
  it('is the lesson slug with a prefix the page can build from the same slug', () => {
    expect(posterKey('start-02-goal-sentence')).toBe('summary-start-02-goal-sentence');
    expect(`summary-${'start-02-goal-sentence'}`).toBe(posterKey('start-02-goal-sentence'));
  });
});
