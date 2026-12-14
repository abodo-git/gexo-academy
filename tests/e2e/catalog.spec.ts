import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** The catalogue, anonymous: nothing published means nothing listed, and it says so
 *  rather than showing an empty page. The owner's view is asserted in lesson.spec.ts,
 *  which already holds a session. */

test('the catalogue tells an anonymous visitor there is nothing published yet', async ({ page }) => {
  const response = await page.goto('/ar/lessons');
  expect(response?.status()).toBe(200);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الدروس');
  await expect(page.getByText('لا درس متاح لك بعد')).toBeVisible();

  // No draft leaks into the list: no lesson title, no sample marker.
  await expect(page.getByText('جرّب ست مهام قبل أن تتعلم')).toHaveCount(0);
  await expect(page.getByText('درس نموذجي')).toHaveCount(0);

  const axe = await new AxeBuilder({ page }).analyze();
  expect(axe.violations.filter((violation) => violation.impact !== 'minor')).toEqual([]);
});
