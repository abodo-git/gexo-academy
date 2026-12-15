import type { Page } from '@playwright/test';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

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
  await reply.url(page, /saved=/);
  return new URL(page.url()).searchParams.get('saved') ?? '';
}

test('ten saves are reachable, a restore writes nothing, and a learner sees none of it', async ({
  browser,
}) => {
  ownedBy('desktop');
  // Sized to a measurement, not to hope. The trace of the gate run that went flaky (56daf8a) gives
  // the phases: three saves 75s, the visitor's two pages 43s, the restore 6s, the fresh-context
  // check 32s - 180s in total against a 180s budget, so the last read lost by four seconds. Each
  // page here costs 3-5x its solo cost inside the gate, and the budget now has margin over the
  // worst measured run instead of sitting exactly on it.
  test.setTimeout(300_000);
  const t0 = Date.now();
  const mark = (what: string) => console.log(`[mark] ${what} ${Date.now() - t0}ms`);

  const editor = await browser.newContext();
  await signIn(editor, OWNER);
  const page = await editor.newPage();

  // The fixture seeds nine older saves, so the list starts one short of its cap. Two saves from the
  // page take it to the cap and prove the trim; the count is asserted as exactly ten rather than as
  // "more than before", which cannot be true once the cap is reached - the retry failed on that.
  expect(await saveSource(page, `حفظة أولى ${Date.now()}`)).toBe('1');
  expect(await saveSource(page, `حفظة ثانية ${Date.now()}`)).toBe('1');
  const rowsAtCap = 10;
  expect(await page.getByTestId('revision-row').count()).toBe(rowsAtCap);
  mark('saved and capped');

  // A save that changes nothing is not a revision: the ten slots are for ten different texts.
  expect(await saveSource(page, null)).toBe('same');
  expect(await page.getByTestId('revision-row').count()).toBe(rowsAtCap);

  // A learner and a count: the draft is not in the catalogue, its page is 404, and neither
  // page shows a revision.
  mark('no-op save checked');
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
  mark('visitor saw nothing');
  const secondRow = page.getByTestId('revision-row').nth(1);
  await secondRow.getByRole('button', { name: 'استعادة نسخة سابقة' }).click();
  await reply.url(page, /restored=1/);
  await reply.visible(page.getByText('وضعت نسخة سابقة في المحرّر'));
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
