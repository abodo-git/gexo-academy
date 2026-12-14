import { describe, expect, it } from 'vitest';
import { challengeOrderProblem } from '@/modules/lessons/challenge-order';

/** A chapter ends with its challenge. */

describe('a chapter that ends with its challenge', () => {
  it('accepts lessons then the challenge', () => {
    expect(
      challengeOrderProblem([
        { slug: 'a', kind: 'lesson', position: 1 },
        { slug: 'b', kind: 'lesson', position: 2 },
        { slug: 'task', kind: 'challenge', position: 3 },
      ]),
    ).toBeNull();
  });

  it('names the lesson that comes after it', () => {
    const problem = challengeOrderProblem([
      { slug: 'task', kind: 'challenge', position: 2 },
      { slug: 'too-late', kind: 'lesson', position: 3 },
    ]);
    expect(problem).toContain('task');
    expect(problem).toContain('too-late');
  });

  it('says nothing about a chapter with no challenge', () => {
    expect(challengeOrderProblem([{ slug: 'a', kind: 'lesson', position: 1 }])).toBeNull();
  });

  it('ignores a lesson before the challenge', () => {
    expect(
      challengeOrderProblem([
        { slug: 'a', kind: 'lesson', position: 1 },
        { slug: 'task', kind: 'challenge', position: 9 },
      ]),
    ).toBeNull();
  });
});
