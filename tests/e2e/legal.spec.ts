import { expect, ownedBy, test } from './fixtures';

/** The two legal pages exist, say they are drafts, and are kept out of the index until they are not.
 *
 *  A draft policy in a search result is worse than no policy: it is a claim made in public. So the pages answer, the
 *  notice is on the face of them, the three blanks are visible as blanks, and the robots tag says noindex.
 */
test('both legal drafts answer in both languages, and are not offered to a crawler', async ({ page }) => {
  ownedBy('desktop');

  for (const path of ['/ar/privacy', '/ar/terms', '/en/privacy', '/en/terms']) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expect(page.getByTestId('legal-draft')).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  }

  // The footer reaches them from any page: a policy nobody can find is a policy that does not exist.
  await page.goto('/ar');
  await expect(page.getByTestId('footer-privacy')).toBeVisible();
  await expect(page.getByTestId('footer-terms')).toBeVisible();

  // The blanks are visible as blanks rather than quietly filled with a guess.
  await page.goto('/ar/privacy');
  const text = (await page.getByTestId('legal-privacy').textContent()) ?? '';
  expect(text).toContain('{{PRIVACY_CONTACT}}');
  expect(text).toContain('{{ENTITY}}');
});
