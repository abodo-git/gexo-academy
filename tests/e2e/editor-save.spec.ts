import { type APIRequestContext, type BrowserContext, expect, test } from '@playwright/test';

/** A change made in the editor, read on a visitor's page.
 *
 *  This is the end of the chain the phase is about: a person edits the source, saves a
 *  version, an admin publishes it, and a visitor reads the new words at the lesson's real
 *  address. The spec then puts the lesson back - unpublish, and save the original source
 *  again - so the catalogue and the lesson are exactly as they were found.
 */

const EDITOR = 'editor@sample.invalid';
const OWNER = 'owner@sample.invalid';
const LESSON = 'start-03-calendar-sessions';
const MARKER = 'التقويم، نسخة المحرّر';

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

test('a version saved in the editor is what a visitor reads once it is published', async ({ browser }) => {
  test.setTimeout(120_000);

  const editor = await browser.newContext();
  await signIn(editor, EDITOR);
  const editorPage = await editor.newPage();
  await editorPage.goto('/ar/editor/' + LESSON);
  const box = editorPage.getByLabel('نصّ الدرس (Markdown)');
  const original = await box.inputValue();
  expect(original).toContain('id: ' + LESSON);

  // A step's heading, not the title: the title is a field on the lesson row, so changing it
  // writes no version. This changes the document a version carries.
  const edited = original.replace('### افتح التقويم', '### افتح التقويم ' + MARKER);
  expect(edited).not.toBe(original);
  await box.fill(edited);
  await editorPage.getByLabel('ما الذي تغيّر؟ (سطر واحد)').fill('تجربة المحرّر');
  await editorPage.getByRole('button', { name: 'احفظ نسخة' }).click();
  await expect(editorPage).toHaveURL(/saved=1/);
  await expect(editorPage.getByText('حُفظت نسخة جديدة.')).toBeVisible();

  // The owner publishes, and the visitor reads the words the editor wrote.
  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();
  await ownerPage.goto('/ar/editor');
  const row = ownerPage.getByTestId('editor-row').filter({ hasText: 'ضع ثلاث جلسات تعلم في تقويمك' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'انشر' }).click();
  await expect(ownerPage).toHaveURL(/done=publish/);

  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(200);
  await expect(visitorPage.getByText(MARKER)).toBeVisible();

  // Put it back: unpublished, and the original source saved again.
  await ownerPage.goto('/ar/editor');
  await ownerPage
    .getByTestId('editor-row')
    .filter({ hasText: 'ضع ثلاث جلسات تعلم في تقويمك' })
    .getByRole('button', { name: 'أوقف النشر' })
    .click();
  await expect(ownerPage).toHaveURL(/done=unpublish/);

  await editorPage.goto('/ar/editor/' + LESSON);
  await editorPage.getByLabel('نصّ الدرس (Markdown)').fill(original);
  await editorPage.getByRole('button', { name: 'احفظ نسخة' }).click();
  await expect(editorPage).toHaveURL(/saved=1/);
  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(404);
});
