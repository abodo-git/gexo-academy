/** The order a reader walks, as a rule over the path.
 *
 *  Four steps, and each one is asserted on its own: the rest of this chapter, then the chapter's task, then the
 *  next chapter of this track, then the next track. The fixture is built so the answer is unambiguous - every
 *  slug says which chapter and which step it is - because the bug this replaces was found by a spec that
 *  happened to look at one link, and the next fixture someone adds would move a link again.
 */
import { describe, expect, it } from 'vitest';
import { nextOnPath, type PathTrack } from '@/modules/catalog/service';

const lesson = (slug: string) => ({ slug, title: slug });
const path: readonly PathTrack[] = [
  {
    chapters: [
      {
        lessons: [lesson('t1-c1-l1'), lesson('t1-c1-l2'), lesson('t1-c1-l3')],
        challenge: lesson('t1-c1-task'),
      },
      // A chapter with no lessons of its own yet: it must be skipped rather than end the path.
      { lessons: [], challenge: null },
      { lessons: [lesson('t1-c2-l1'), lesson('t1-c2-l2')], challenge: null },
    ],
  },
  {
    chapters: [{ lessons: [lesson('t2-c1-l1')], challenge: lesson('t2-c1-task') }],
  },
];

describe('the path order', () => {
  it('walks the rest of the chapter before anything else', () => {
    expect(nextOnPath(path, 't1-c1-l1')?.slug).toBe('t1-c1-l2');
    expect(nextOnPath(path, 't1-c1-l2')?.slug).toBe('t1-c1-l3');
  });

  it('ends a chapter at its task, not at a lesson from another track', () => {
    expect(nextOnPath(path, 't1-c1-l3')?.slug).toBe('t1-c1-task');
  });

  it('moves to the next chapter of the same track after the task', () => {
    // The task is a leaf: nothing follows it inside its chapter, so the path continues in the track.
    expect(nextOnPath(path, 't1-c1-task')?.slug).toBe('t1-c2-l1');
  });

  it('skips an empty chapter instead of stopping at it', () => {
    expect(nextOnPath(path, 't1-c1-task')?.slug).toBe('t1-c2-l1');
    expect(nextOnPath(path, 't1-c2-l2')?.slug).toBe('t2-c1-l1');
  });

  it('carries on into the next track at the end of this one', () => {
    expect(nextOnPath(path, 't1-c2-l1')?.slug).toBe('t1-c2-l2');
    expect(nextOnPath(path, 't1-c2-l2')?.slug).toBe('t2-c1-l1');
  });

  it('has nothing after the last thing on the path', () => {
    expect(nextOnPath(path, 't2-c1-task')).toBeNull();
  });

  it('has no answer for a lesson that is not on the path this reader walks', () => {
    expect(nextOnPath(path, 'zz-elsewhere')).toBeNull();
    // A draft the catalogue left out is exactly this case: not on the path, so not "next".
    expect(nextOnPath([{ chapters: [{ lessons: [], challenge: null }] }], 't1-c1-l1')).toBeNull();
  });
});
