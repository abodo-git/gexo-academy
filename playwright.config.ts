import { randomUUID } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

/** The gate's webhook secret, one per run.
 *
 *  It used to be a literal, in this file and in three specs: a value beside the word "secret" in a public
 *  repository, for a gate that only needs both sides to agree. Generated here it agrees by construction, and
 *  `process.env` is set before any worker forks, so the specs inherit exactly the value the server was given.
 *  The gate still posts a really signed webhook and still proves the replay rule; what it no longer does is
 *  publish a constant that reads like a credential.
 */
process.env.BILLING_TEST_SECRET ??= randomUUID();

const PORT = 3100;
const baseURL = `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  // One retry, locally as well as in CI. Measured on this one-core box: the gate's failures are
  // timeouts, never wrong assertions - the same test passes alone in 1.9-18s and takes 60-170s in
  // company, and the failing test moves between runs. A retry does not hide that: the report says
  // `flaky` and names the test, while a skip would say nothing and a longer timeout would make a
  // real hang look like slowness. docs/decisions.md holds the numbers.
  retries: 1,
  workers: 1,
  // The suite signs in with a real magic link for every actor, and the whole gate runs on one
  // database connection: a test that takes five seconds alone takes longer in company. The
  // default thirty seconds turned that load into failures that read like broken rules.
  timeout: 60_000,
  // 10s is right for an element that should already be there, and wrong for one a server action
  // produces: the press timer has measured one reply at 11-14s inside the gate. `reply` in
  // tests/e2e/fixtures.ts is the helper for those waits (30s); this floor covers anything a spec
  // has not converted yet, so the class cannot come back one test at a time.
  expect: { timeout: 20_000 },
  reporter: [['list']],
  // The gate ends with one line of what it waited for; see tests/e2e/teardown.ts.
  globalTeardown: './tests/e2e/teardown.ts',
  use: {
    baseURL,
    channel: 'chrome',
    // One core in this box: the server, the database and the browser compete for it, and every
    // extra renderer process makes each navigation slower (measured: 0.13s at the start of a
    // project, 6.4s near its end). One renderer and no GPU keeps the browser inside its share.
    launchOptions: {
      args: ['--renderer-process-limit=1', '--disable-gpu', '--disable-dev-shm-usage'],
    },
    locale: 'ar-EG',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile-375', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'desktop-1280', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `${baseURL}/ar`,
    // Never reuse a server: a leftover process from an earlier run serves the
    // previous build, so the gate would test code that is not in the tree.
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DEV_OUTBOX: '1',
      GATE_RATE_LIMIT_OFF: '1',
      // Timing is on in the gate so a slow request is printed with its own SQL and duration.
      SLOW_QUERY_MS: process.env.SLOW_QUERY_MS ?? '300',
      SLOW_PAGE_MS: process.env.SLOW_PAGE_MS ?? '2000',
      // The gate posts a really signed webhook to prove the replay rule, so the signed test provider is
      // registered in the server the gate starts. The spec signs with the same value.
      BILLING_TEST_SECRET: process.env.BILLING_TEST_SECRET,
      // The gate's server trusts the signed test provider, so a webhook it receives is one it verified.
      BILLING_PROVIDER: process.env.BILLING_PROVIDER ?? 'signed-test',
      // `next start` runs with NODE_ENV=production, and the fake provider is refused there by design. The gate says
      // so explicitly rather than relying on it being the default.
      ALLOW_FAKE_BILLING: '1',
    },
  },
});
