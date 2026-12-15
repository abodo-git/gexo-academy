import { AxeBuilder } from '@axe-core/playwright';
import { signIn } from './auth';
import { expect, ownedBy, reply, test } from './fixtures';

/** Phase 4's acceptance line: every interactive block works from a keyboard and passes axe.
 *
 *  The blocks are proved one by one by their own specs; this is the page that holds them together,
 *  measured the way a reader meets it - the fixture lesson with its quiz, its flashcards, its matching
 *  and ordering, its checklist, its compare and its hotspot on one page. Serious and critical only:
 *  the same rule the other axe checks in this suite use.
 */

const OWNER = 'owner@sample.invalid';
const SLUG = 'zz-revision-fixture';

test('a lesson holding the interactive blocks passes axe', async ({ browser }) => {
  ownedBy('mobile');
  test.setTimeout(120_000);

  const context = await browser.newContext();
  await signIn(context, OWNER);
  const page = await context.newPage();

  try {
    await page.goto(`/ar/lessons/${SLUG}`);
    // The page has to be the real one: the blocks are on it, not a notice about them.
    await reply.visible(page.getByText('ما المقصود بالهدف؟'));
    await expect(page.getByText('أضف الرقم')).toBeVisible();
    await expect(page.getByText('كتبت موعدًا واحدًا')).toBeVisible();
    // The reveal is a native disclosure, so it is keyboard-operable without a handler: its summary is
    // the label, and opening it shows the block written inside it.
    const summary = page.getByText('افتح التلميح');
    await expect(summary).toBeVisible();
    await summary.click();
    await reply.visible(page.getByText('التلميح داخل الإظهار: ابدأ بخطوة واحدة.'));

    const results = await new AxeBuilder({ page }).analyze();
    const serious = results.violations.filter(
      (violation) => violation.impact === 'serious' || violation.impact === 'critical',
    );
    expect(
      serious.map(
        (violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
  } finally {
    await context.close();
  }
});
