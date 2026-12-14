import { type APIRequestContext, type BrowserContext, expect, test } from '@playwright/test';

/** The editor keeps the work.
 *
 *  Two things are measured here, and neither of them writes a version: the markdown the
 *  importer stored comes back in the editor, so a person edits the source the lesson was
 *  built from rather than a copy of it; and a save that fails the linter hands the text
 *  back with the line numbers, instead of a page that says "error" over an empty box.
 */

const EDITOR = 'editor@sample.invalid';
const LESSON = 'start-02-goal-sentence';

async function lastLink(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.get('/api/dev/outbox');
  const body = (await response.json()) as { messages: { to: string; body: string }[] };
  return body.messages.filter((m) => m.to === email).at(-1)?.body ?? '';
}

async function signIn(context: BrowserContext, email: string): Promise<void> {
  const page = await context.newPage();
  const before = await lastLink(context.request, email);
  await page.goto('/ar/login');
  await page.getByLabel('بريدك').fill(email);
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();
  await expect(page).toHaveURL(/sent=1/);
  for (let i = 0; i < 60; i += 1) {
    const link = await lastLink(context.request, email);
    if (link && link !== before && link.includes('/api/auth/magic-link/verify')) {
      await page.goto(link);
      await expect(page).toHaveURL(/\/ar$/);
      await page.close();
      return;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no magic-link message arrived for ${email}`);
}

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
