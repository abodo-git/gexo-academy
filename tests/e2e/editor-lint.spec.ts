import type { APIRequestContext, BrowserContext } from '@playwright/test';
import { signIn } from './auth';
import { expect, test } from './fixtures';

/** The editor keeps the work.
 *
 *  Two things are measured here, and neither of them writes a version: the markdown the
 *  importer stored comes back in the editor, so a person edits the source the lesson was
 *  built from rather than a copy of it; and a save that fails the linter hands the text
 *  back with the line numbers, instead of a page that says "error" over an empty box.
 */

const EDITOR = 'editor@sample.invalid';
const LESSON = 'start-02-goal-sentence';

test('the editor opens the stored source, and a refused save gives the text back with its lines', async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const editor = await browser.newContext();
  await signIn(editor, EDITOR);
  const page = await editor.newPage();

  await page.goto('/ar/editor/' + LESSON);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const box = page.getByLabel('نصّ الدرس (Markdown)');
  const stored = await box.inputValue();
  // The importer kept the source: the editor reopens the file, not a rendering of it.
  expect(stored).toContain('id: ' + LESSON);

  const broken = '# عنوان فقط بلا جبهة ولا أقسام';
  await box.fill(broken);
  await page.getByRole('button', { name: 'احفظ نسخة' }).click();
  await expect(page).toHaveURL(/refused=lint/);
  const refusal = page.getByRole('alert').filter({ hasText: 'لم يُحفظ' });
  await expect(refusal).toBeVisible();
  await expect(refusal).toContainText('سطر');
  // The person's text survived the refusal.
  await expect(page.getByLabel('نصّ الدرس (Markdown)')).toHaveValue(broken);
});
