/** The window: it counts, it refuses past the limit, and it starts again when it ends. */
import { beforeEach, describe, expect, it } from 'vitest';
import { decide, hit, resetLimits } from '@/lib/rate-limit';

const LIMIT = 3;
const WINDOW = 60_000;

describe('a fixed window', () => {
  it('allows up to the limit and refuses the next one', () => {
    const first = decide(undefined, 1_000, LIMIT, WINDOW);
    expect(first.decision.allowed).toBe(true);
    expect(first.decision.remaining).toBe(2);

    const third = decide(decide(first.next, 1_100, LIMIT, WINDOW).next, 1_200, LIMIT, WINDOW);
    expect(third.decision.allowed).toBe(true);
    expect(third.decision.remaining).toBe(0);

    const fourth = decide(third.next, 1_300, LIMIT, WINDOW);
    expect(fourth.decision.allowed).toBe(false);
    expect(fourth.decision.retryAfter).toBeGreaterThan(0);
  });

  it('starts again when the window ends, rather than staying shut', () => {
    const opened = decide(undefined, 1_000, LIMIT, WINDOW);
    const after = decide(opened.next, 1_000 + WINDOW, LIMIT, WINDOW);
    expect(after.decision.allowed).toBe(true);
    expect(after.next.count).toBe(1);
  });

  it('keeps one key away from another', () => {
    resetLimits();
    for (let i = 0; i < LIMIT; i += 1) expect(hit('a', LIMIT, WINDOW, 5_000).allowed).toBe(true);
    expect(hit('a', LIMIT, WINDOW, 5_000).allowed).toBe(false);
    expect(hit('b', LIMIT, WINDOW, 5_000).allowed).toBe(true);
  });
});
