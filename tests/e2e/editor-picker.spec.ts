import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** The editor's key picker: an author inserts a stored key instead of typing it from memory.
 *
 *  Nothing is saved here: the spec presses the button and reads the textarea, so the lesson it opens is
 *  left exactly as it was.
 */

const OWNER = 'owner@sample.invalid';
const SLUG = 'zz-revision-fixture';
const KEY = 'fixture-cover';

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP4z8AARww4OQD1MQv1NXv7ggAAAABJRU5ErkJggg==',
  'base64',
);

test('the editor lists the stored keys, and a press puts one where the cursor is', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    // The key has to exist for the picker to offer it; the same key uploaded again replaces, so this
    // writes nothing a second run would see differently.
    await page.goto('/ar/editor/assets');
    await page.getByLabel('المفتاح').fill(KEY);
    await page.setInputFiles('#file', { name: `${KEY}.png`, mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: 'ارفع الصورة' }).click();
    await reply.url(page, /done=stored/);

    await page.goto(`/ar/editor/${SLUG}`);
    const row = page.getByTestId('picker-key').filter({ hasText: KEY });
    await reply.visible(row);

    // Put the cursor at the end of the box, then press the button: the key lands there, selected.
    const box = page.locator('#source');
    await box.focus();
    await box.evaluate((node) => {
      const area = node as HTMLTextAreaElement;
      area.setSelectionRange(area.value.length, area.value.length);
    });
    const before = await box.inputValue();
    await row.getByRole('button', { name: 'أدرج المفتاح' }).click();
    await expect(box).toHaveValue(`${before}${KEY}`);
    expect(await box.evaluate((node) => (node as HTMLTextAreaElement).selectionStart)).toBe(before.length);
    await expect(page.getByRole('status')).toHaveText(KEY);
  } finally {
    await context.close();
  }
});
