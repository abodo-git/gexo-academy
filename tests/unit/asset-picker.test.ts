/** What the editor's picker lists: stored keys first, then the keys a lesson names with nothing stored,
 *  each key once. The order is the point - an author looks for what they can use before what is broken. */
import { describe, expect, it } from 'vitest';
import { pickableKeys } from '@/modules/assets/picker';

describe('pickableKeys', () => {
  it('lists stored keys first, then named keys with no bytes, each once', () => {
    const keys = pickableKeys(
      ['zebra', 'cover'],
      [
        { key: 'cover', lessons: [{ title: 'درس' }] },
        { key: 'missing-one', lessons: [{ title: 'درس آخر' }] },
      ],
    );
    expect(keys).toEqual([
      { key: 'cover', stored: true, namedBy: [] },
      { key: 'zebra', stored: true, namedBy: [] },
      { key: 'missing-one', stored: false, namedBy: ['درس آخر'] },
    ]);
  });

  it('says which lesson names a key with no bytes', () => {
    const keys = pickableKeys([], [{ key: 'gone', lessons: [{ title: 'درس أول' }, { title: 'درس ثانٍ' }] }]);
    expect(keys).toEqual([{ key: 'gone', stored: false, namedBy: ['درس أول', 'درس ثانٍ'] }]);
  });

  it('is empty when nothing is stored and nothing is named', () => {
    expect(pickableKeys([], [])).toEqual([]);
  });
});
