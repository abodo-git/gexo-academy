import type { Browser } from '@playwright/test';
import { signIn } from './auth';
import { expect, expectOnlyTheSearchFixture, ownedBy, test } from './fixtures';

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
/** The one lesson these specs are allowed to publish: a sample lesson alone in a draft
 *  track, so no other spec asserts anything about it and nothing it does can reach the
 *  catalogue a visitor reads. `tests/unit/publish-specs.test.ts` fails if a spec publishes
 *  anything else, or publishes without a `finally`. */
const PUBLISH_FIXTURE = 'zz-publish-fixture';
const LESSON_TITLE = 'درس العيّنة للنشر';
const FIXTURE_TITLE = LESSON_TITLE;

/** Put the fixture back, whatever the test did: unpublish it if it is public. Runs in a
 *  `finally`, because the failure mode this replaces was a spec that failed before its own
 *  restore step and left a lesson published for every spec that ran after it. */
async function restoreFixture(browser: Browser): Promise<void> {
  // No `test.setTimeout` here: in this runner a hook spends the test's own budget, so lowering it
  // inside a hook lowers the test. Measured: it turned a 61s body into a 90s timeout. The net is
  // kept cheap instead - the body unpublishes its own lesson, and this runs only if it did not.
  const started = Date.now();
  const owner = await browser.newContext();
  try {
    await signIn(owner, OWNER);
    const page = await owner.newPage();
    await page.goto('/ar/editor');
    const row = page.getByTestId('editor-row').filter({ hasText: FIXTURE_TITLE });
    if ((await row.count()) === 0) return;
    if ((await row.getByTestId('editor-state').textContent()) === 'منشور') {
      await row.getByRole('button', { name: 'أوقف النشر' }).click();
      await page.waitForURL(/done=unpublish/);
    }
  } finally {
    await owner.close();
    console.log(`[restore] ${Date.now() - started}ms`);
  }
}

// The fixture is put back to a draft before each test as well as after it: a test that failed
// before its own restore step used to leave the lesson published, and the next spec then found
// an "unpublish" button where it expected "publish" and waited for it until the test timed out.
test.beforeEach(async ({ browser }) => {
  await restoreFixture(browser);
});

test('a draft is invisible to a visitor, an editor cannot publish it, and the owner publishing it makes the page real', async ({
  browser,
}) => {
  ownedBy('desktop');
  // Three sign-ins and a full publish cycle: under a gate that runs the whole suite the
  // same steps take twice as long, and a timeout that fits alone fails in company.
  test.setTimeout(240_000);
  const t0 = Date.now();
  const mark = (what: string) => console.log(`[mark] ${what} ${Date.now() - t0}ms`);
  // The test puts the fixture back itself; the net below only has to run when it could not.
  let needsRestore = true;
  try {
    // 1. A visitor: the direct link does not exist, and the catalogue says so.
    const visitor = await browser.newContext();
    const visitorPage = await visitor.newPage();
    expect((await visitorPage.goto(`/ar/lessons/${PUBLISH_FIXTURE}`))?.status()).toBe(404);
    await visitorPage.goto('/ar/lessons');
    // The published fixture is the one row a visitor sees; this lesson is not among them.
    await expectOnlyTheSearchFixture(visitorPage);
    await expect(visitorPage.getByText(LESSON_TITLE)).toHaveCount(0);

    mark('visitor done');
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

    mark('editor page done');
    // 3. The same editor posts the form directly, the way a determined person would.
    const refused = await editor.request.post('/api/editor/publish', {
      form: { id: lessonId ?? '', intent: 'publish', locale: 'ar' },
      maxRedirects: 0,
    });
    expect([302, 303, 307]).toContain(refused.status());
    const refusalPage = await editorPage.goto('/ar/editor?refused=not-allowed');
    expect(refusalPage?.status()).toBe(200);
    await expect(editorPage.getByText('لم يُنفَّذ: دورك لا ينشر.')).toBeVisible();

    mark('editor refusal done');
    // 4. Still not public: the visitor's page has not changed.
    expect((await visitorPage.goto(`/ar/lessons/${PUBLISH_FIXTURE}`))?.status()).toBe(404);

    mark('visitor still 404');
    // 5. The owner publishes, and the visitor's page is the proof.
    const owner = await browser.newContext();
    await signIn(owner, OWNER);
    const ownerPage = await owner.newPage();
    await ownerPage.goto('/ar/editor');
    const ownerRow = ownerPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE });
    await ownerRow.getByRole('button', { name: 'انشر' }).click();
    await expect(ownerPage).toHaveURL(/done=publish/);
    await expect(ownerPage.getByText('نُشر الدرس.')).toBeVisible();
    mark('owner published');

    expect((await visitorPage.goto(`/ar/lessons/${PUBLISH_FIXTURE}`))?.status()).toBe(200);
    await expect(visitorPage.getByRole('heading', { name: LESSON_TITLE })).toBeVisible();
    // The catalogue counts lessons, and a chapter's task is not one of them: the editor's own
    // state is where a published challenge shows, and the visitor's page above is the proof.
    await ownerPage.goto('/ar/editor');
    await expect(
      ownerPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE }).getByTestId('editor-state'),
    ).toHaveText('منشور');

    // 6. Put it back: unpublished is unpublished on the page, not only in the row. The editor page
    // is the one loaded just above - it already reads «منشور», and loading it again to read the same
    // word was a page load inside the gate for nothing.
    const backRow = ownerPage.getByTestId('editor-row').filter({ hasText: LESSON_TITLE });
    await backRow.getByRole('button', { name: 'أوقف النشر' }).click();
    await expect(ownerPage).toHaveURL(/done=unpublish/);
    needsRestore = false;

    expect((await visitorPage.goto(`/ar/lessons/${PUBLISH_FIXTURE}`))?.status()).toBe(404);
    await visitorPage.goto('/ar/lessons');
    await expect(visitorPage.getByText(LESSON_TITLE)).toHaveCount(0);
  } finally {
    if (needsRestore) await restoreFixture(browser);
    mark('restored');
  }
});
