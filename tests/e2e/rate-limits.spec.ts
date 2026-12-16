import { signIn } from './auth';
import { expect, ownedBy, test } from './fixtures';

/** The two places a stranger's loop costs us, throttled and proved.
 *
 *  The webhook has had this since it shipped (`webhook-limit.spec.ts`). Q&A and search did not: a script could post
 *  questions without end, and walk the catalogue one query at a time. Both now refuse, and this is the spec that
 *  says so with the same requests a browser makes.
 *
 *  The search half sends a made-up forwarding address so the limit is measured on its own key rather than on whatever
 *  the other specs have spent; the Q&A half is per person, so it uses the learner and a fixture lesson.
 */
// A learner of its own: this spec spends the whole Q&A window, and a shared learner would take the next spec's
// question with it. `votes.spec` failed exactly that way when this used the common one.
const LEARNER = 'learner-limits@sample.invalid';
const LESSON = 'zz-search-fixture';

test('search refuses past its minute, and says so on the page', async ({ page }) => {
  ownedBy('desktop');
  test.setTimeout(120_000);

  const headers = { 'x-forwarded-for': '203.0.113.77' };
  let refused = 0;

  for (let i = 0; i < 61; i += 1) {
    const response = await page.request.get(`/ar/search?q=${i}`, { headers });
    if (response.status() === 200) {
      const body = await response.text();
      if (body.includes('data-testid="search-limited"')) refused += 1;
    }
  }

  // Sixty a minute: the sixty-first is the one that refuses, and it refuses by saying so rather than by a blank page.
  expect(refused).toBeGreaterThan(0);
  const shown = await page.request.get('/ar/search?q=again', { headers });
  expect(await shown.text()).toContain('data-testid="search-limited"');
});

test('asking refuses past twenty writes in ten minutes', async ({ browser }) => {
  ownedBy('desktop');
  test.setTimeout(180_000);

  const context = await browser.newContext();
  await signIn(context, LEARNER);

  try {
    let refused = 0;
    let lastStatus = 0;
    for (let i = 0; i < 21; i += 1) {
      const response = await context.request.post('/api/community/questions', {
        form: { slug: LESSON, intent: 'ask', body: `سؤال ${i}`, locale: 'ar' },
        maxRedirects: 0,
      });
      lastStatus = response.status();
      if (lastStatus === 429) refused += 1;
    }
    expect(refused, 'the twenty-first write should have been refused').toBeGreaterThan(0);
    expect(lastStatus).toBe(429);
  } finally {
    await context.close();
  }
});
