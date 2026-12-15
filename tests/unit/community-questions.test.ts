/** The words a question may carry. The rest of Q&A needs a database; this is the part that decides what
 *  gets written, so it is pure and tested here. */
import { describe, expect, it } from 'vitest';
import { bodyRefusal, QUESTION_MAX, QUESTION_MIN } from '@/modules/community/questions';

describe('a question body', () => {
  it('is refused when it is too short to be understood', () => {
    expect(bodyRefusal('')).toBe('body-short');
    expect(bodyRefusal('   ')).toBe('body-short');
    expect(bodyRefusal('a'.repeat(QUESTION_MIN - 1))).toBe('body-short');
  });

  it('is accepted at the boundary, and spaces around it are not counted', () => {
    expect(bodyRefusal('a'.repeat(QUESTION_MIN))).toBeNull();
    expect(bodyRefusal(`   ${'a'.repeat(QUESTION_MIN)}   `)).toBeNull();
  });

  it('is refused when it is longer than the limit', () => {
    expect(bodyRefusal('a'.repeat(QUESTION_MAX + 1))).toBe('body-long');
    expect(bodyRefusal('a'.repeat(QUESTION_MAX))).toBeNull();
  });
});
