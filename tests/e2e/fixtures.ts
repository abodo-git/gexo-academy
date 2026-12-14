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

export const test = base.extend<{ slowPages: undefined }>({
  slowPages: [
    async ({ browser }, use) => {
      const original = browser.newContext.bind(browser);
      const patched = async (...args: Parameters<Browser['newContext']>) => {
        const context = await original(...args);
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
