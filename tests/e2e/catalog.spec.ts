import AxeBuilder from '@axe-core/playwright';
import { expect, expectOnlyTheSearchFixture, ownedBy, test } from './fixtures';

/** The catalogue, anonymous: nothing published means nothing listed, and it says so
 *  rather than showing an empty page. The owner's view is asserted in lesson.spec.ts,
 *  which already holds a session. */

test('the catalogue shows an anonymous visitor the published lesson and no draft', async ({
  page,
}, testInfo) => {
  ownedBy('desktop');
  const response = await page.goto('/ar/lessons');
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الدروس');

  // The published lesson is listed, and no draft leaks in beside it. Named rows, not a total: the fixture the
  // gate publishes in a visible track is the only thing a visitor may see here.
  await expectOnlyTheSearchFixture(page);
  await expect(page.getByText('درس نموذجي')).toHaveCount(0);

  // The full run is the mobile project's; desktop keeps contrast, which can differ with width.
  const axe =
    testInfo.project.name === 'desktop-1280'
      ? await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
      : await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter((violation) => violation.impact !== 'minor')).toEqual([]);
});
