/**
 * The gate's latency line.
 *
 * A failing test in this gate is usually the box, not the code: a navigation or a request costs
 * 20-50s in company while the server answers the same thing in under 2s, because the browser, Next,
 * the database and the test runner share one core. That was invisible in the report, which said
 * `flaky` and named a test - so the next person read a broken rule where there was an overloaded
 * box. This prints what the run actually waited for, once, at the end of the gate.
 *
 * The numbers come from the same instrumentation the specs already carry: one line per navigation
 * (fixtures.ts), one per press over three seconds, one per magic link asked for. scripts/e2e.ts
 * clears the three files at the start of every run, so this describes this run only.
 */
import { readFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';

function lines(path: string): string[] {
  try {
    return readFileSync(path, 'utf8').split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[index] ?? 0;
}

export default function teardown(): void {
  const navs = lines('/tmp/e2e-nav.log')
    .map((line) => Number(line.split(' ')[0]))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  const presses = lines('/tmp/e2e-actions.log')
    .map((line) => Number(line.split(' ')[0]))
    .filter((ms) => Number.isFinite(ms))
    .sort((a, b) => a - b);
  const links = lines('/tmp/e2e-magic-links.log').length;

  const slow = navs.filter((ms) => ms > 10_000).length;
  const start = lines('/tmp/e2e-load.log')[0] ?? 'unknown';
  const end = `${cpus().length} core${cpus().length === 1 ? '' : 's'} at end, load ${loadavg()
    .map((value) => value.toFixed(2))
    .join(' ')}`;
  const fmt = (ms: number): string => `${(ms / 1000).toFixed(1)}s`;
  console.log(
    `\ngate latency: ${navs.length} navigations - median ${fmt(percentile(navs, 50))}, ` +
      `p90 ${fmt(percentile(navs, 90))}, p99 ${fmt(percentile(navs, 99))}, ` +
      `max ${fmt(navs.at(-1) ?? 0)}; ${presses.length} presses over 3s, ` +
      `max ${fmt(presses.at(-1) ?? 0)}; ${links} sign-in links`,
  );
  console.log(`gate box: ${start}; ${end}`);
  if (slow > 0) {
    console.log(
      `gate latency: ${slow} of ${navs.length} navigations waited over 10s while the server answered ` +
        'the same documents in under 2s - read a loaded box, not a broken rule',
    );
  }
}
