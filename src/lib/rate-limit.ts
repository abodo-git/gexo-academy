/**
 * A fixed-window limit, in the process, for the endpoints where a stranger's loop costs money.
 *
 * Why a window and not a token bucket: a window is the thing a person can reason about ("sixty a minute") and the
 * thing an attacker cannot make cheaper by spreading requests out. Why in the process and not a table: a write per
 * request is itself the cost the limit exists to avoid, and this deployment is one server. The moment it is more
 * than one, this file is the thing that has to move to a shared store - and the comment says so rather than
 * pretending otherwise.
 *
 * Past the limit the answer is a refusal, not a queue: a webhook that waits is a webhook that later does work
 * nobody asked for, and the provider already retries.
 */
export interface Window {
  readonly count: number;
  /** When the current window ends. */
  readonly resetsAt: number;
}

export interface Decision {
  readonly allowed: boolean;
  readonly remaining: number;
  /** Seconds until the window ends, for the `Retry-After` header. */
  readonly retryAfter: number;
}

/** The rule, as arithmetic: a window that has ended starts again at one, and a window that has not counts up. */
export function decide(
  current: Window | undefined,
  now: number,
  limit: number,
  windowMs: number,
): {
  readonly decision: Decision;
  readonly next: Window;
} {
  const fresh = current === undefined || now >= current.resetsAt;
  const count = fresh ? 1 : current.count + 1;
  const resetsAt = fresh ? now + windowMs : current.resetsAt;
  return {
    decision: {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfter: Math.max(1, Math.ceil((resetsAt - now) / 1000)),
    },
    next: { count, resetsAt },
  };
}

const windows = new Map<string, Window>();

export function hit(key: string, limit: number, windowMs: number, now = Date.now()): Decision {
  const { decision, next } = decide(windows.get(key), now, limit, windowMs);
  windows.set(key, next);
  return decision;
}

/** Forget one key's window. A limit that counts *failures* needs this on success, so a person who keeps proving
 *  themselves never spends their allowance on being right. */
export function clear(key: string): void {
  windows.delete(key);
}

/** For a test that must start from a known state, and for nothing else. */
export function resetLimits(): void {
  windows.clear();
}
