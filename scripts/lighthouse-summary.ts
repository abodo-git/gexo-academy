/**
 * The budget's numbers, printed where a person can read them.
 *
 * A passing assertion run prints nothing but "All results processed", so the only place the actual bytes lived was an
 * uploaded artifact behind an API token - and a number nobody can see is a number that gets replaced by whatever the
 * next person measures on their own machine. That is how a development box's four-second first paint ended up in a
 * report as the user's experience.
 *
 * So every run prints one line per URL, whatever the assertions said.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

interface Report {
  readonly finalUrl: string;
  readonly audits: Record<
    string,
    { readonly numericValue?: number; readonly details?: { items?: unknown[] } }
  >;
  readonly categories: Record<string, { readonly score?: number }>;
}

function scriptBytes(report: Report): number | null {
  const items = report.audits['resource-summary']?.details?.items as
    | { resourceType?: string; transferSize?: number }[]
    | undefined;
  const script = items?.find((item) => item.resourceType === 'script');
  return typeof script?.transferSize === 'number' ? script.transferSize : null;
}

const number = (report: Report, key: string, digits = 0): string => {
  const value = report.audits[key]?.numericValue;
  return typeof value === 'number' ? value.toFixed(digits) : '?';
};

/** Print one line per report in a directory. Returns how many it read, so a caller can say when there were none. */
export function printBudgetSummary(directory: string): number {
  let files: string[];
  try {
    files = readdirSync(directory).filter((name) => name.startsWith('lhr-') && name.endsWith('.json'));
  } catch {
    return 0;
  }
  const reports = files
    .map((name) => JSON.parse(readFileSync(join(directory, name), 'utf8')) as Report)
    .sort((a, b) => a.finalUrl.localeCompare(b.finalUrl));

  for (const report of reports) {
    const bytes = scriptBytes(report);
    const perf = report.categories.performance?.score;
    console.log(
      `budget: ${report.finalUrl.replace(/^https?:\/\/[^/]+/, '')} script=${bytes ?? '?'}B ` +
        `lcp=${number(report, 'largest-contentful-paint')}ms tbt=${number(report, 'total-blocking-time')}ms ` +
        `cls=${number(report, 'cumulative-layout-shift', 3)} perf=${perf === undefined ? '?' : Math.round(perf * 100)}`,
    );
  }
  return reports.length;
}
