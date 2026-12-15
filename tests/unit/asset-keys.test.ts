/** Which image keys a lesson names, and which of those nothing is stored for.
 *
 *  The rule that decides a delete is the one that has to be right: a key a lesson names cannot go, and
 *  the author is told which lesson to edit first. The walk is pure, so it is tested without a database.
 */
import { describe, expect, it } from 'vitest';
import { assetKeysOf } from '@/modules/assets/store';

describe('assetKeysOf', () => {
  it('finds the keys an image, a compare and a hotspot name', () => {
    const content = {
      read: {
        blocks: [
          { type: 'paragraph', text: 'نص' },
          { type: 'image', assetId: 'cover', alt: 'غلاف' },
          {
            type: 'compare',
            beforeAssetId: 'before',
            afterAssetId: 'after',
            beforeLabel: 'ق',
            afterLabel: 'ب',
          },
          { type: 'hotspot', assetId: 'screen', spots: [{ x: 1, y: 2, title: 't', body: 'b' }] },
        ],
        nowAction: { type: 'now', action: 'افعل' },
      },
      do: { steps: [{ title: 'خطوة', blocks: [{ type: 'image', assetId: 'step-image', alt: 'خ' }] }] },
    };
    expect(assetKeysOf(content).sort()).toEqual(['after', 'before', 'cover', 'screen', 'step-image']);
  });

  it('returns each key once, however many blocks name it', () => {
    const content = {
      blocks: [
        { type: 'image', assetId: 'cover', alt: 'a' },
        { type: 'image', assetId: 'cover', alt: 'b' },
      ],
    };
    expect(assetKeysOf(content)).toEqual(['cover']);
  });

  it('ignores anything that is not a key a block names', () => {
    expect(assetKeysOf({ blocks: [{ type: 'paragraph', text: 'assetId=cover' }] })).toEqual([]);
    expect(assetKeysOf(null)).toEqual([]);
  });
});
