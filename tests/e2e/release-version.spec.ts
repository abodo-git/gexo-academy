import { readFileSync } from 'node:fs';
import { expect, ownedBy, test } from './fixtures';

/** The release number is readable off the site, and it is the one in `package.json`.
 *
 *  A version that only exists in a file nobody deploys is a version nobody can report: when somebody says "the lesson
 *  page broke", the first question is which build they were on. The footer answers it, and this asserts it matches the
 *  number a release would be tagged with rather than a second copy typed into a component.
 *
 *  The number is read off disk rather than imported: a JSON import in this runner needs an import attribute, and the
 *  file is one line away either way.
 */
const VERSION = (
  JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }
).version;

test('the footer carries the version this build was made from', async ({ page }) => {
  ownedBy('desktop');

  await page.goto('/ar');
  const version = page.getByTestId('footer-version');
  await expect(version).toBeVisible();
  await expect(version).toContainText(VERSION);
});
