/** The four alert rules, each fired and each held quiet. A rule nobody has seen fire is a rule nobody knows works. */
import { describe, expect, it } from 'vitest';
import {
  FAILED_SIGN_INS,
  firingRules,
  RULES,
  type Sample,
  SERVER_ERROR_RATE,
  SLOW_RESPONSES,
  WEBHOOK_FAILURES,
} from '@/modules/observability/alerts';

const NOW = 1_700_000_000_000;
const at = (minutesAgo: number, ok: boolean, ms?: number): Sample => ({
  at: NOW - minutesAgo * 60_000,
  ok,
  ms,
});

describe('alert rules', () => {
  it('fires on six webhook failures in ten minutes and not on five', () => {
    const five = Array.from({ length: 5 }, (_, index) => at(index, false));
    expect(WEBHOOK_FAILURES.fires(five)).toBe(false);
    expect(WEBHOOK_FAILURES.fires([...five, at(6, false)])).toBe(true);
    // A window, not a history: failures older than it are not counted.
    const old = Array.from({ length: 6 }, (_, index) => at(20 + index, false));
    expect(firingRules(old, NOW, [WEBHOOK_FAILURES])).toEqual([]);
  });

  it('judges the server error rate only on real volume', () => {
    const few = [at(1, false), at(1, false), at(1, true)];
    expect(SERVER_ERROR_RATE.fires(few)).toBe(false);
    const quiet = Array.from({ length: 40 }, (_, index) => at(index / 10, index !== 0));
    expect(SERVER_ERROR_RATE.fires(quiet)).toBe(false);
    const bad = Array.from({ length: 40 }, (_, index) => at(index / 10, index > 5));
    expect(SERVER_ERROR_RATE.fires(bad)).toBe(true);
  });

  it('fires on a slow ninety-ninth percentile, not on one slow request, and not on a small window', () => {
    const hundred = (slow: number): Sample[] =>
      Array.from({ length: 100 }, (_, index) => at(index / 20, true, index < slow ? 5_000 : 40));
    // One slow request in a hundred is a slow query, not a slow server.
    expect(SLOW_RESPONSES.fires(hundred(1))).toBe(false);
    expect(SLOW_RESPONSES.fires(hundred(3))).toBe(true);
    // Forty samples cannot carry a ninety-ninth percentile: one unlucky request would page someone.
    expect(SLOW_RESPONSES.fires(hundred(1).slice(0, 40))).toBe(false);
    // No timings at all is not a slow server, it is a caller that did not measure.
    expect(SLOW_RESPONSES.fires(Array.from({ length: 100 }, (_, index) => at(index / 20, true)))).toBe(false);
  });

  it('fires on twenty refused sign-ins and not on nineteen', () => {
    const nineteen = Array.from({ length: 19 }, (_, index) => at(index / 10, false));
    expect(FAILED_SIGN_INS.fires(nineteen)).toBe(false);
    expect(FAILED_SIGN_INS.fires([...nineteen, at(2, false)])).toBe(true);
  });

  it('answers with the rules that fired, in the order they are declared', () => {
    const samples = Array.from({ length: 120 }, (_, index) => at(index / 20, false, 4_000));
    const fired = firingRules(samples, NOW).map((rule) => rule.id);
    expect(fired).toEqual(['webhook-failures', 'server-error-rate', 'slow-responses', 'failed-sign-ins']);
    expect(RULES).toHaveLength(4);
  });
});
