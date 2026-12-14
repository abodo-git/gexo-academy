import { expect, ownedBy, test } from './fixtures';

/** A draft lesson is not readable by an anonymous visitor. This runs without a
 *  session on purpose, so it has its own file: the owner's file signs in once. */

test('a draft lesson is not readable by an anonymous visitor', async ({ page }) => {
  ownedBy('desktop');
  await page.goto('/ar/lessons/start-01-six-tasks');

  // The refusal is the point: no lesson content reaches the page.
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('جرّب ست مهام قبل أن تتعلم');
  await expect(page.getByText('نفّذ المهام الست')).toHaveCount(0);
  await expect(page.getByText('This page could not be found')).toBeVisible();

  // A real 404, not a soft one: the route lives in a group with no loading boundary,
  // because a boundary lets the shell flush before the page can refuse.
  expect((await page.request.get('/ar/lessons/start-01-six-tasks')).status()).toBe(404);
  expect((await page.request.get('/ar/lessons/no-such-lesson')).status()).toBe(404);
});

test('an anonymous visitor gets no way to mark a step, because there is nowhere to keep it', async ({
  page,
}) => {
  ownedBy('desktop');
  await page.goto('/ar/lessons/start-01-six-tasks');
  await expect(page.getByText('This page could not be found')).toBeVisible();
  await expect(page.getByRole('button', { name: 'أنجزت هذه الخطوة' })).toHaveCount(0);
});
