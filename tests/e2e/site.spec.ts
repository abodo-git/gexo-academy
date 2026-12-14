import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** The home page in its final form: Arabic first, right to left, no invented
 *  numbers, and the empty catalogue state instead of a fake course. */

test('home is Arabic, right to left, and finished', async ({ page }, testInfo) => {
  const response = await page.goto('/ar');
  expect(response?.status()).toBe(200);

  const html = page.locator('html');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(html).toHaveAttribute('dir', 'rtl');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('لا مسار منشور بعد')).toBeVisible();

  await page.screenshot({
    path: `test-results/shots/home-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test('home has no horizontal scroll', async ({ page }) => {
  await page.goto('/ar');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('home passes axe with nothing serious or critical', async ({ page }) => {
  await page.goto('/ar');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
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
  const response = await page.goto('/en');
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Every lesson ends with something you do',
  );
});

test('the design page shows tokens, components and the four states', async ({ page }, testInfo) => {
  await page.goto('/ar/design');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const state of ['loading', 'empty', 'error', 'done']) {
    await expect(page.getByText(state, { exact: true })).toBeVisible();
  }
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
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
  await page.screenshot({
    path: `test-results/shots/design-${testInfo.project.name}.png`,
    fullPage: true,
  });
});

test('the bare domain opens the Arabic tree', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/ar$/);
});
