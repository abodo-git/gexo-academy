/**
 * The specs' `test`, with slow pages named.
 *
 * A gate failure that moves from spec to spec is an environment problem, and the only way to
 * argue about it with evidence is a number with a name: the page that took seconds and where
 * it was. This wraps every context a spec opens and prints any document response slower than
 * SLOW_PAGE_MS, so the slowest request in a run can be read off the log instead of guessed.
 */
import { appendFileSync } from 'node:fs';
import { type Browser, test as base, expect, type Locator, type Page } from '@playwright/test';
import { signIn } from './auth';

export { expect };

/** Everyone the specs sign in as, signed in once per worker before any test's clock starts.
 *
 * A sign-in is three HTTP requests per person. Standalone they cost about a second; in the gate
 * they were measured at 20-50s each, because the browser, Next, the database and the test runner
 * share one core. Inside a test that budget comes out of the test's own 180s: the failing
 * entitlement attempt spent its first 167s on six sign-in requests and never reached its subject.
 *
 * Hook time is not charged to a test's timeout, and the session cache in `auth.ts` is module state
 * that survives across spec files in a worker, so the first file pays and every later file's
 * `signIn` is one `addCookies` plus one session check. Nothing is skipped and no budget moves:
 * this is setup work, done where setup work belongs. */
const FIXTURE_PEOPLE = [
  'owner@sample.invalid',
  'editor@sample.invalid',
  'editor2@sample.invalid',
  'editor3@sample.invalid',
  'learner@sample.invalid',
  'audit-fixture@sample.invalid',
  'account-learner@sample.invalid',
  'account-other@sample.invalid',
  'roles-fixture@sample.invalid',
  'playwright@sample.invalid',
];

let warmed: Promise<void> | null = null;

base.beforeAll(async ({ browser }) => {
  // Desktop only: it runs nearly every test, so ten people warmed once is paid back twenty times.
  // The mobile project runs three viewport tests and its own sign-in stays inside their clocks,
  // where it has always fitted; warming ten people there would add thirty requests to a gate that
  // answers one in twenty seconds, to save three.
  if (base.info().project.name !== 'desktop-1280') return;
  warmed ??= (async () => {
    for (const email of FIXTURE_PEOPLE) {
      const context = await browser.newContext();
      try {
        await signIn(context, email);
      } finally {
        await context.close().catch(() => undefined);
      }
    }
  })();
  await warmed;
});

/** Which project owns a test.
 *
 * Every test names one owner. Only a few assert something a viewport decides (a rail that must
 * stay current while scrolling, a page that must not scroll sideways, the tap targets axe only
 * sees at 375), and those say `both`. Measured on this one-core box: running all 27 tests in
 * both projects took 17.0m and the failure moved from spec to spec, while the same tests alone
 * take seconds - so the suite was doing twice the work to answer each question once. An owner
 * is named, never hidden: the reason is in the spec that calls this.
 */
export function ownedBy(owner: 'mobile' | 'desktop' | 'both'): void {
  if (owner === 'both') return;
  const wanted = owner === 'mobile' ? 'mobile-375' : 'desktop-1280';
  base.skip(
    base.info().project.name !== wanted,
    `owned by ${wanted}: the viewport is not what this test asserts (docs/decisions.md)`,
  );
}

/** What one server action costs before its reply is on the page.
 *
 * Measured, not assumed: the press timer below has recorded 11-14s for a single server action's
 * reply inside the gate (the publish press at 12.1s, three editor saves at 11.3-14.3s), while
 * Playwright's default expect budget is 10s. That gap is why a wait that follows a press went
 * flaky three times in one afternoon, each time in a different test - lesson.spec:200 lost its
 * «وصل الإثبات.» wait to it while the same test passed on the retry in 1.3s.
 *
 * So the budget lives here once. `reply` below is how a spec waits on what a press produced;
 * `expect` stays for everything that does not follow a press, where 10s is right and a wrong
 * selector should fail fast.
 */
export const ACTION_REPLY_MS = 30_000;

/** Waits on the reply a server action produced, with the measured budget above.
 *
 * One function, four shapes, because those are the four things a reply does: it makes something
 * visible, it changes a text, it changes a count, or it lands on a URL. */
export const reply = {
  visible: (locator: Locator): Promise<void> => expect(locator).toBeVisible({ timeout: ACTION_REPLY_MS }),
  text: (locator: Locator, value: string | RegExp): Promise<void> =>
    expect(locator).toHaveText(value, { timeout: ACTION_REPLY_MS }),
  contains: (locator: Locator, value: string | RegExp): Promise<void> =>
    expect(locator).toContainText(value, { timeout: ACTION_REPLY_MS }),
  count: (locator: Locator, value: number): Promise<void> =>
    expect(locator).toHaveCount(value, { timeout: ACTION_REPLY_MS }),
  url: (page: Page, pattern: string | RegExp): Promise<void> =>
    page.waitForURL(pattern, { timeout: ACTION_REPLY_MS }),
};

/** The one lesson the gate publishes in a track the catalogue shows.
 *
 *  Anonymous catalogue assertions name it instead of counting rows. A total is the assertion that breaks for
 *  a reason unrelated to the change - a fixture in another spec, a new chapter - and the row is what the
 *  spec is actually about. decisions.md says so in as many words. */
export const SEARCH_FIXTURE_TITLE = 'درس عيّنة البحث';

/** What an anonymous visitor sees when the only published lesson is the search fixture: that row, and no
 *  draft anywhere, and no "nothing published" state. */
export async function expectOnlyTheSearchFixture(page: Page): Promise<void> {
  await reply.visible(page.getByRole('link', { name: new RegExp(SEARCH_FIXTURE_TITLE) }));
  await expect(page.getByText('لا درس متاح لك بعد')).toHaveCount(0);
  for (const draft of ['جرّب ست مهام قبل أن تتعلم', 'اكتب هدفك بجملة فيها رقم وموعد', 'درس العيّنة للنشر']) {
    await expect(page.getByText(draft, { exact: false })).toHaveCount(0);
  }
}

const SLOW_PAGE_MS = Number(process.env.SLOW_PAGE_MS ?? 2000);

/** Every navigation, with the time Playwright waited for it.
 *
 * The `[slow-page]` line below measures the document response, which stays in milliseconds
 * while a navigation takes ten seconds: the wait is the load event, not the network. The trace
 * of a failing desktop test showed 63.0s, 60.0s, 12.8s, 12.3s, 11.5s for the same kind of
 * step, and the numbers grew as the project went on - so the growth is what is being measured
 * here, in a file, one line per navigation. */
export const NAV_LOG = '/tmp/e2e-nav.log';

function timeNavigations(page: Page): void {
  const original = page.goto.bind(page);
  const patched = async (...args: Parameters<Page['goto']>) => {
    const started = Date.now();
    const response = await original(...args);
    appendFileSync(NAV_LOG, `${Date.now() - started} ${String(args[0])}\n`);
    return response;
  };
  (page as unknown as { goto: typeof patched }).goto = patched;
}

/** Every click and fill, with the time it took.
 *
 * The navigation log answered "which page load is slow". It could not answer "which press is slow",
 * and the last three failures were exactly that: one click that submits a form and waits for the
 * server took 38.4s, and a proof submission timed out the same way. A press that takes longer than
 * SLOW_ACTION_MS is printed with the control it pressed, so a timeout names the press and not only
 * the test.
 */
const SLOW_ACTION_MS = Number(process.env.SLOW_ACTION_MS ?? 3000);
export const ACTION_LOG = '/tmp/e2e-actions.log';

const instrumented = Symbol('instrumented');

/** Wrap the locator methods once per worker: specs press `locator.click()`, not `page.click()`, so
 *  patching the page object measured nothing at all (the first version of this printed no lines). */
function timeActions(page: Page): void {
  const proto = Object.getPrototypeOf(page.locator('body')) as Record<string, unknown> & {
    [instrumented]?: boolean;
  };
  if (proto[instrumented]) return;
  proto[instrumented] = true;
  for (const name of ['click', 'fill', 'check']) {
    const original = proto[name] as (...args: unknown[]) => Promise<void>;
    proto[name] = async function patched(this: unknown, ...args: unknown[]) {
      const started = Date.now();
      try {
        return await original.apply(this, args);
      } finally {
        const took = Date.now() - started;
        if (took >= SLOW_ACTION_MS) {
          // A locator press carries options, not a selector: the useful part is the action and the
          // time, and the trace holds the rest for the test that failed.
          const selector = (this as { _selector?: string })._selector ?? '';
          console.log(`[slow-action] ${took}ms ${name} ${selector}`.trimEnd());
          appendFileSync(ACTION_LOG, `${took} ${name} ${selector}\n`);
        }
      }
    };
  }
}

function watch(page: Page): void {
  timeNavigations(page);
  timeActions(page);
  page.on('requestfinished', (request) => {
    if (request.resourceType() !== 'document') return;
    const timing = request.timing();
    const took = timing.responseEnd;
    if (took >= SLOW_PAGE_MS) {
      console.log(`[slow-page] ${Math.round(took)}ms ${request.url()}`);
    }
  });
}

/** Contexts a test opened through `browser.newContext()`. Playwright closes the contexts its
 *  own fixtures make, not the ones a spec makes by hand, and a spec that opens three leaves
 *  three pages rendering while the next spec runs. By the end of the desktop project that is
 *  dozens of live pages: the trace of lesson.spec showed 10.4s to navigate, 10.2s to reload
 *  and 8.2s for a locator count, on a page whose document arrived in milliseconds. */
const opened: import('@playwright/test').BrowserContext[] = [];

export const test = base.extend<{ slowPages: undefined }>({
  slowPages: [
    async ({ browser }, use) => {
      const original = browser.newContext.bind(browser);
      const patched = async (...args: Parameters<Browser['newContext']>) => {
        const context = await original(...args);
        opened.push(context);
        context.on('page', watch);
        for (const page of context.pages()) watch(page);
        return context;
      };
      (browser as unknown as { newContext: typeof patched }).newContext = patched;
      await use(undefined);
    },
    { auto: true },
  ],
});

// Registered after `test` exists, and closes whatever a test left open.
test.afterEach(async () => {
  while (opened.length > 0) {
    const context = opened.pop();
    await context?.close().catch(() => undefined);
  }
});
