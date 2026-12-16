/**
 * The four things worth waking someone for, as arithmetic.
 *
 * Each rule is a pure function over a window of samples, so it can be evaluated by whatever the host eventually
 * chooses - a cron in the app, a query in the provider's dashboard, or the alert seam in `src/lib/log.ts` - without
 * the rule changing shape. A rule that lives inside one vendor's query language is a rule nobody can test.
 *
 * The thresholds are chosen against this product's own traffic, not copied: a lesson page is served in tens of
 * milliseconds, a checkout is a handful of requests an hour, and a webhook is a provider retrying. What is quiet at
 * this size is loud at ten times it, which is why the numbers are here with their reasons rather than inline.
 */
export interface Sample {
  readonly at: number;
  readonly ok: boolean;
  readonly ms?: number;
}

export interface Rule {
  readonly id: string;
  readonly why: string;
  readonly windowMs: number;
  /** The smallest number of samples the rule will judge: below it, a window is noise rather than a signal. */
  readonly minimum: number;
  readonly fires: (samples: readonly Sample[]) => boolean;
}

const within = (samples: readonly Sample[], now: number, windowMs: number): readonly Sample[] =>
  samples.filter((sample) => sample.at > now - windowMs);

const failures = (samples: readonly Sample[]): number => samples.filter((sample) => !sample.ok).length;

/** A provider retrying a webhook is normal; six failures in ten minutes is not, and it means money is not landing. */
export const WEBHOOK_FAILURES: Rule = {
  id: 'webhook-failures',
  why: 'a payment callback failing repeatedly means an entitlement is not being granted',
  windowMs: 10 * 60 * 1000,
  minimum: 6,
  fires: (samples) => failures(samples) > 5,
};

/** Five percent of a real volume: one 500 in five requests is a broken page, one in a hundred is a bad request. */
export const SERVER_ERROR_RATE: Rule = {
  id: 'server-error-rate',
  why: 'a page failing for one visitor in twenty is a page that is down for somebody',
  windowMs: 10 * 60 * 1000,
  minimum: 20,
  fires: (samples) => samples.length >= 20 && failures(samples) / samples.length > 0.05,
};

/** Two seconds at the ninety-ninth percentile: the budget in `04` is 2.5s of first paint, and a server that takes
 *  two seconds to answer has spent it before the browser sees a byte. */
export const SLOW_RESPONSES: Rule = {
  id: 'slow-responses',
  why: 'a slow server spends the page budget before the browser has rendered anything',
  windowMs: 5 * 60 * 1000,
  // A hundred samples, because a ninety-ninth percentile of forty is the slowest of forty: one unlucky request would
  // page someone, which is how a rule gets muted. At this product's traffic a hundred requests is a few minutes.
  minimum: 100,
  fires: (samples) => {
    const timed = samples.map((sample) => sample.ms).filter((ms): ms is number => typeof ms === 'number');
    if (timed.length < 100) return false;
    const sorted = [...timed].sort((a, b) => a - b);
    // The 99th of a hundred is the second slowest: one outlier is a slow query, two in a hundred is a slow server.
    const p99 = sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.99) - 1)] ?? 0;
    return p99 > 2000;
  },
};

/** Twenty refused sign-ins in ten minutes is a person guessing at an address, or a mail loop of our own. */
export const FAILED_SIGN_INS: Rule = {
  id: 'failed-sign-ins',
  why: 'a burst of refused sign-ins is either an attack or a broken mail path, and both need a person',
  windowMs: 10 * 60 * 1000,
  minimum: 20,
  fires: (samples) => failures(samples) >= 20,
};

export const RULES: readonly Rule[] = [WEBHOOK_FAILURES, SERVER_ERROR_RATE, SLOW_RESPONSES, FAILED_SIGN_INS];

/** Which rules fire for this window, judged at `now`. The caller does the fetching; this does the deciding. */
export function firingRules(
  samples: readonly Sample[],
  now = Date.now(),
  rules: readonly Rule[] = RULES,
): readonly Rule[] {
  return rules.filter((rule) => {
    const window = within(samples, now, rule.windowMs);
    return window.length >= rule.minimum && rule.fires(window);
  });
}
