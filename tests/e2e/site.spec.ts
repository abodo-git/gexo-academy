import AxeBuilder from '@axe-core/playwright';
import { expect, ownedBy, test } from './fixtures';

/** The home page in its final form: Arabic first, right to left, no invented
 *  numbers, and the empty catalogue state instead of a fake course. */

test('home is Arabic, right to left, and finished', async ({ page }, testInfo) => {
  ownedBy('desktop');
  const response = await page.goto('/ar');
  expect(response?.status()).toBe(200);

  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('لا مسار منشور بعد')).toBeVisible();

  // Evidence for a person, not an assertion: a full-page PNG cost 104s inside the gate
  // and 3.1s alone (measured in review.spec), so pictures are taken only with SHOTS=1.
  if (process.env.SHOTS === '1') {
    await page.screenshot({
      path: `test-results/shots/home-${testInfo.project.name}.png`,
      fullPage: true,
      animations: 'disabled',
    });
  }
});

test('home has no horizontal scroll', async ({ page }) => {
  ownedBy('mobile');
  await page.goto('/ar');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('home passes axe with nothing serious or critical', async ({ page }, testInfo) => {
  ownedBy('mobile');
  // The full axe run belongs to the mobile project: touch targets only exist at 360 wide.
  // Desktop keeps the two checks that differ with width - contrast, and that the first
  // interactive element is reachable by keyboard - because a wide layout can break either.
  const desktop = testInfo.project.name === 'desktop-1280';
  await page.goto('/ar');
  const results = desktop
    ? await new AxeBuilder({ page }).withRules(['color-contrast']).analyze()
    : await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  if (desktop) {
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveCount(1);
  }
  const blocking = results.violations.filter(
    (violation) => violation.impact === 'serious' || violation.impact === 'critical',
  );
  expect(
    blocking,
    JSON.stringify(
      blocking.map((v) => ({ id: v.id, nodes: v.nodes.length })),
      null,
      2,
    ),
  ).toEqual([]);
});

test('the English tree is prepared and left to right', async ({ page }) => {
  ownedBy('desktop');
  const response = await page.goto('/en');
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Every lesson ends with something you do',
  );
});

test('the design page is a developer page and does not exist in a production build', async ({ page }) => {
  ownedBy('desktop');
  const response = await page.goto('/ar/design');
  expect(response?.status()).toBe(404);
  await expect(page.getByText('This page could not be found')).toBeVisible();

  // And it is not offered in the navigation a learner sees.
  await page.goto('/ar');
  await expect(page.getByRole('link', { name: 'نظام التصميم' })).toHaveCount(0);
});

test('the bare domain opens the Arabic tree', async ({ page }) => {
  ownedBy('desktop');
  await page.goto('/');
  await expect(page).toHaveURL(/\/ar$/);
});
