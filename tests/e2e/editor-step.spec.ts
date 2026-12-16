import { titleHash } from '@/modules/lessons/steps';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 6's acceptance, in one line: the "where people got stuck" report opens the editor AT the step.
 *
 *  The editor is one textarea, so landing on a step means selecting its line. The step id comes from the importer -
 *  the hash of the step's title - and this spec derives it the same way the importer does, from the source the editor
 *  itself shows. A test that hard-coded an id would pass while the derivation was broken.
 */
const OWNER = 'owner@sample.invalid';
const LESSON = 'start-01-six-tasks';

test('the editor lands on the step a report names, with that line selected', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    await page.goto(`/ar/editor/${LESSON}`);
    const source = await page.locator('#source').inputValue();
    const heading = source.split('\n').find((line) => /^###\s+\S/.test(line)) ?? '';
    expect(heading, 'the lesson has a step heading to land on').not.toBe('');
    const stepTitle = heading
      .replace(/^###\s+/, '')
      .replace(/\s*\{#[a-z0-9-]+\}\s*$/, '')
      .trim();
    const id = titleHash(stepTitle);

    await page.goto(`/ar/editor/${LESSON}?step=${id}`);
    await reply.visible(page.getByTestId('step-anchor'));
    // The line is selected in the textarea, which is what "opens at the step" means for a source editor.
    const selected = await page.locator('#source').evaluate((element) => {
      const textarea = element as HTMLTextAreaElement;
      return textarea.value.slice(textarea.selectionStart, textarea.selectionEnd);
    });
    expect(selected).toBe(heading);

    // A step the source does not have says so rather than landing on the nearest heading.
    await page.goto(`/ar/editor/${LESSON}?step=deleted-step`);
    await reply.visible(page.getByTestId('step-anchor'));
    await expect(page.getByTestId('step-anchor')).toContainText('لم تعد');
  } finally {
    await context.close();
  }
});
