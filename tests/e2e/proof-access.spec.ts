import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { type APIRequestContext, type BrowserContext, expect, test } from '@playwright/test';

/** Who may read a stored proof file: anonymous and another learner get 404, the person
 *  who sent it and a reviewer get the bytes. Synthetic fixture bytes only. */

const OWNER = 'owner@sample.invalid';
const EDITOR = 'editor@sample.invalid';
const LEARNER = 'learner@sample.invalid';
const STORAGE = process.env.PROOF_STORAGE_DIR ?? join(process.cwd(), '.dev', 'proofs');

async function lastLink(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.get('/api/dev/outbox');
  const body = (await response.json()) as { messages: { to: string; body: string }[] };
  return body.messages.filter((message) => message.to === email).at(-1)?.body ?? '';
}

async function signIn(context: BrowserContext, email: string): Promise<void> {
  const page = await context.newPage();
  const before = await lastLink(context.request, email);
  await page.goto('/ar/login');
  await page.getByLabel('بريدك').fill(email);
  await page.getByRole('button', { name: 'أرسل رابط الدخول' }).click();
  await expect(page).toHaveURL(/sent=1/);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const link = await lastLink(context.request, email);
    if (link && link !== before && link.includes('/api/auth/magic-link/verify')) {
      await page.goto(link);
      await expect(page).toHaveURL(/\/ar$/);
      await page.close();
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`no magic-link message arrived for ${email}`);
}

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
}) => {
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
  await page.goto('/ar/lessons/start-01-six-tasks');
  await page.setInputFiles('input[type=file]', {
    name: 'answers.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(BYTES),
  });
  await page.getByRole('button', { name: 'أرسل الإثبات' }).click();
  await expect(page).toHaveURL(/proof=sent/);

  const reviewer = await owner.newPage();
  await reviewer.goto('/ar/review');
  await reviewer.getByRole('link', { name: 'جرّب ست مهام قبل أن تتعلم' }).click();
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
  await page.goto('/ar/lessons/start-01-six-tasks');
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
