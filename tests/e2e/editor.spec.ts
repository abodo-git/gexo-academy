import { type APIRequestContext, type BrowserContext, expect, test } from '@playwright/test';

/** Publishing, measured on the page.
 *
 *  Two rules from the product owner, both asserted as pages rather than as rows: a learner
 *  sees nothing unpublished - not by the direct link, not in the catalogue - and
 *  "published" counts only when a visitor's page showed the lesson. An `editor` writes
 *  drafts and does not publish, even by posting the form directly.
 *
 *  The spec puts the catalogue back the way it found it: it publishes one lesson, reads the
 *  visitor's page, then unpublishes it and reads the visitor's page again. A check that
 *  writes has to delete what it created, or the next spec inherits a live lesson.
 */

const EDITOR = 'editor@sample.invalid';
const OWNER = 'owner@sample.invalid';
const LESSON = 'start-01-six-tasks';
const LESSON_TITLE = 'جرّب ست مهام قبل أن تتعلم';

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

test('a draft is invisible to a visitor, an editor cannot publish it, and the owner publishing it makes the page real', async ({
  browser,
}) => {
  test.setTimeout(90_000);

  // 1. A visitor: the direct link does not exist, and the catalogue says so.
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(404);
  await visitorPage.goto('/ar/lessons');
  await expect(visitorPage.getByText('لا درس متاح لك بعد')).toBeVisible();
  await expect(visitorPage.getByText(LESSON_TITLE)).toHaveCount(0);

  // 2. An editor: the tree is theirs, the publish switch is not.
  const editor = await browser.newContext();
  await signIn(editor, EDITOR);
  const editorPage = await editor.newPage();
  await editorPage.goto('/ar/editor');
  await expect(editorPage.getByRole('heading', { level: 1 })).toHaveText('المحتوى');
  await expect(editorPage.getByText('النشر ليس من دورك')).toBeVisible();

  const row = editorPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE });
  await expect(row).toBeVisible();
  await expect(row.getByTestId('editor-state')).toHaveText('مسودّة');
  // No switch on the page for this role at all, so there is nothing to click.
  await expect(row.getByRole('button')).toHaveCount(0);
  const lessonId = await row.getAttribute('data-lesson-id');
  expect(lessonId).toMatch(/^[0-9a-f-]{36}$/);

  // 3. The same editor posts the form directly, the way a determined person would.
  const refused = await editor.request.post('/api/editor/publish', {
    form: { id: lessonId ?? '', intent: 'publish', locale: 'ar' },
    maxRedirects: 0,
  });
  expect([302, 303, 307]).toContain(refused.status());
  const refusalPage = await editorPage.goto('/ar/editor?refused=not-allowed');
  expect(refusalPage?.status()).toBe(200);
  await expect(editorPage.getByText('لم يُنفَّذ: دورك لا ينشر.')).toBeVisible();

  // 4. Still not public: the visitor's page has not changed.
  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(404);

  // 5. The owner publishes, and the visitor's page is the proof.
  const owner = await browser.newContext();
  await signIn(owner, OWNER);
  const ownerPage = await owner.newPage();
  await ownerPage.goto('/ar/editor');
  const ownerRow = ownerPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE });
  await ownerRow.getByRole('button', { name: 'انشر' }).click();
  await expect(ownerPage).toHaveURL(/done=publish/);
  await expect(ownerPage.getByText('نُشر الدرس.')).toBeVisible();

  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(200);
  await expect(visitorPage.getByRole('heading', { name: LESSON_TITLE })).toBeVisible();
  // The catalogue counts what the page shows: the same visit sees it listed.
  await visitorPage.goto('/ar/lessons');
  await expect(visitorPage.getByText(LESSON_TITLE)).toBeVisible();

  // 6. Put it back: unpublished is unpublished on the page, not only in the row.
  await ownerPage.goto('/ar/editor');
  const backRow = ownerPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE });
  await expect(backRow.getByTestId('editor-state')).toHaveText('منشور');
  await backRow.getByRole('button', { name: 'أوقف النشر' }).click();
  await expect(ownerPage).toHaveURL(/done=unpublish/);

  expect((await visitorPage.goto('/ar/lessons/' + LESSON))?.status()).toBe(404);
  await visitorPage.goto('/ar/lessons');
  await expect(visitorPage.getByText('لا درس متاح لك بعد')).toBeVisible();
});
