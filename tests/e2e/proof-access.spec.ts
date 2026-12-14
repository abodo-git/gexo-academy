import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** Who may read a stored proof file: anonymous and another learner get 404, the person
 *  who sent it and a reviewer get the bytes. Synthetic fixture bytes only.
 *
 *  The lesson is the gate's own fixture, not a real one: a proof on a real lesson depends on
 *  what every earlier spec did to that lesson, and the queue entry then fails to appear for a
 *  reason that has nothing to do with who may read a file. */

const OWNER = 'owner@sample.invalid';
const EDITOR = 'editor@sample.invalid';
const LEARNER = 'learner@sample.invalid';
const STORAGE = process.env.PROOF_STORAGE_DIR ?? join(process.cwd(), '.dev', 'proofs');

async function storedFiles(): Promise<number> {
  try {
    return (await readdir(STORAGE)).length;
  } catch {
    return 0;
  }
}

const BYTES = new TextEncoder().encode('proof fixture, not a real person work');

test('a proof file is readable by the person who sent it and a reviewer, and by nobody else', async ({
  browser,
}, testInfo) => {
  // Mobile owns this one. It asserts who may read a stored file - a route rule, not a viewport -
  // so it runs in whichever project finishes it, and the measurement says which: alone on desktop
  // it takes 7.4s with /ar/review answering in 376ms, and inside the desktop project the same
  // navigation took 41.3s three times and the click never found the queue within 90s. Mobile ran
  // it in 9.4s inside a loaded gate. The old desktop skip is gone: a check that runs somewhere
  // beats a skip that runs nowhere, and docs/decisions.md holds the numbers.
  ownedBy('mobile');
  // Three sign-ins and a file upload; under the full suite the same steps take longer than
  // the default timeout, which is a slow gate rather than a broken rule.
  test.setTimeout(90_000);
  // The sender is an editor, not the owner: the person who sends a file must not be the
  // person who can review it, or the test would prove nothing about a second reader.
  const sender = await browser.newContext();
  const owner = await browser.newContext();
  const stranger = await browser.newContext();
  await signIn(sender, EDITOR);
  await signIn(owner, OWNER);
  await signIn(stranger, LEARNER);

  const page = await sender.newPage();
  await page.goto('/ar/lessons/zz-publish-fixture');
  await page.setInputFiles('input[type=file]', {
    name: 'answers.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(BYTES),
  });
  await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  await expect(page).toHaveURL(/proof=sent/);

  const reviewer = await owner.newPage();
  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'درس العيّنة للنشر' }).click();
  const fileHref = await reviewer.getByRole('link', { name: 'افتح الملف' }).getAttribute('href');
  expect(fileHref).toBeTruthy();
  const filePath = fileHref as string;

  const anonymous = await browser.newContext();
  expect((await anonymous.request.get(filePath)).status()).toBe(404);
  await anonymous.close();
  expect((await stranger.request.get(filePath)).status()).toBe(404);

  const own = await sender.request.get(filePath);
  expect(own.status()).toBe(200);
  expect(new Uint8Array(await own.body())).toEqual(BYTES);
  expect((await owner.request.get(filePath)).status()).toBe(200);

  const before = await storedFiles();
  await page.goto('/ar/lessons/zz-publish-fixture');
  await page.setInputFiles('input[type=file]', {
    name: 'answers-2.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(BYTES),
  });
  await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  await expect(page).toHaveURL(/proof=sent/);
  expect(await storedFiles()).toBe(before);

  await sender.close();
  await owner.close();
  await stranger.close();
});
