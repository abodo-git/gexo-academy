/**
 * The specs' `test`, with slow pages named.
 *
 * A gate failure that moves from spec to spec is an environment problem, and the only way to
 * argue about it with evidence is a number with a name: the page that took seconds and where
 * it was. This wraps every context a spec opens and prints any document response slower than
 * SLOW_PAGE_MS, so the slowest request in a run can be read off the log instead of guessed.
 */
import { type Browser, test as base, expect, type Page } from '@playwright/test';

export { expect };

const SLOW_PAGE_MS = Number(process.env.SLOW_PAGE_MS ?? 2000);

function watch(page: Page): void {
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
