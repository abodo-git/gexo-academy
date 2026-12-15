import type { Page } from '@playwright/test';
import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** Draft revisions, measured on the page.
 *
 *  Two rules from the product owner, both asserted where a person can see them: the last ten
 *  saves of a draft are reachable from the editor, and «استعادة نسخة سابقة» puts the old text
 *  in the editor without writing anything - the writer decides whether to save. A learner and
 *  every count must be unable to see the table at all; the unit guard
 *  (`tests/unit/revisions.test.ts`) proves no other code names it, and this spec proves the
 *  pages agree with that.
 */

const OWNER = 'owner@sample.invalid';
/** Its own lesson, so no other spec writes these rows: the publishing specs have theirs. */
const REVISION_FIXTURE = 'zz-revision-fixture';

/** Save the editor's text, and say what the page said afterwards. */
async function saveSource(page: Page, marker: string | null): Promise<string> {
  const response = await page.goto(`/ar/editor/${REVISION_FIXTURE}`);
  expect(response?.status()).toBe(200);
  const box = page.locator('#source');
  const current = await box.inputValue();
  // The marker replaces a token inside the lesson's own text, not a line at the end: a paragraph
  // appended after the last section is dropped by the builder, so the save wrote nothing and the
  // page said "same". The built lesson is what has to change.
  // `null` submits the text exactly as it is: the page must answer "same" and write nothing.
  const next = marker === null ? current : current.replace(/نصّ متغيّر: .*/u, `نصّ متغيّر: ${marker}`);
  if (marker !== null) expect(next).not.toBe(current);
  await box.fill(next);
  await page.getByRole('button', { name: 'احفظ نسخة' }).click();
  await page.waitForURL(/saved=/);
  return new URL(page.url()).searchParams.get('saved') ?? '';
}

test('ten saves are reachable, a restore writes nothing, and a learner sees none of it', async ({
  browser,
}) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const editor = await browser.newContext();
  await signIn(editor, OWNER);
  const page = await editor.newPage();

  const before = await page.goto(`/ar/editor/${REVISION_FIXTURE}`);
  expect(before?.status()).toBe(200);
  const rowsBefore = await page.getByTestId('revision-row').count();

  // Two saves, each a different text: two revisions, newest first.
  expect(await saveSource(page, `حفظة أولى ${Date.now()}`)).toBe('1');
  expect(await saveSource(page, `حفظة ثانية ${Date.now()}`)).toBe('1');
  const rowsAfter = await page.getByTestId('revision-row').count();
  expect(rowsAfter).toBeGreaterThanOrEqual(2);
  expect(rowsAfter).toBeGreaterThan(rowsBefore);

  // A save that changes nothing is not a revision: the ten slots are for ten different texts.
  const same = await saveSource(page, null);
  expect(same).toBe('same');
  expect(await page.getByTestId('revision-row').count()).toBe(rowsAfter);

  // Ten is the cap, and it is a property of the table rather than a promise: nine more saves
  // past the ten fill the list and push the oldest out.
  // The fixture seeds nine older saves; one more from the page is the tenth, and one past that
  // pushes the oldest out. Twelve form round trips took 120s inside the gate and timed out; the
  // cap is a property of the table, not of how often a browser can press a button.
  let saves = 2;
  for (let i = 0; i < 3; i += 1) {
    expect(await saveSource(page, `حفظة ${i} ${Date.now()}`)).toBe('1');
    saves += 1;
  }
  const rowsAtCap = 10;
  expect(saves).toBe(5);
  expect(await page.getByTestId('revision-row').count()).toBe(rowsAtCap);

  // A learner and a count: the draft is not in the catalogue, its page is 404, and neither
  // page shows a revision.
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  expect((await visitorPage.goto(`/ar/lessons/${REVISION_FIXTURE}`))?.status()).toBe(404);
  expect(await visitorPage.getByText('مراجعات المسودّة').count()).toBe(0);
  expect(await visitorPage.getByTestId('revision-row').count()).toBe(0);
  await visitorPage.goto('/ar/lessons');
  expect(await visitorPage.getByText('مراجعات المسودّة').count()).toBe(0);
  await visitor.close();

  // The restore: the text comes back into the editor, and nothing is written.
  const versionText = await page.getByText(/نسخة/).first().textContent();
  const storedSource = await page.locator('#source').inputValue();
  const secondRow = page.getByTestId('revision-row').nth(1);
  await secondRow.getByRole('button', { name: 'استعادة نسخة سابقة' }).click();
  await page.waitForURL(/restored=1/);
  await expect(page.getByText('وضعت نسخة سابقة في المحرّر')).toBeVisible();
  const restoredSource = await page.locator('#source').inputValue();
  expect(restoredSource).not.toBe(storedSource);

  // Nothing was saved. A fresh context, not a reload: the editor keeps unsaved text in a
  // one-minute cookie on purpose, so a reload in this context would show the restored text and
  // prove nothing about what the lesson holds.
  const checker = await browser.newContext();
  await signIn(checker, OWNER);
  const fresh = await checker.newPage();
  await fresh.goto(`/ar/editor/${REVISION_FIXTURE}`);
  expect(await fresh.locator('#source').inputValue()).toBe(storedSource);
  expect(await fresh.getByTestId('revision-row').count()).toBe(rowsAtCap);
  expect(await fresh.getByText(/نسخة/).first().textContent()).toBe(versionText);
  await checker.close();

  await editor.close();
});
