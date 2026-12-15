import { expect, ownedBy, test } from './fixtures';

/** The headers every response carries, and the one sandbox attribute `09` names by name.
 *
 *  Both are the kind of thing that is invisible until it is missing, so they are asserted where they are set: on a
 *  real response, and on the iframe a lesson's `embed-sim` block renders. */
test('a response carries the security headers, and an embed runs without same-origin', async ({ page }) => {
  ownedBy('desktop');

  const response = await page.goto('/ar');
  expect(response?.status()).toBe(200);
  const headers = response?.headers() ?? {};
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(headers['permissions-policy']).toContain('camera=()');
  expect(headers['x-frame-options']).toBe('SAMEORIGIN');

  // The content policy: a nonce per request, and no 'unsafe-inline' where a script could hide.
  const policy = headers['content-security-policy'] ?? '';
  expect(policy).toContain("script-src 'self' 'nonce-");
  expect(policy).toContain("'strict-dynamic'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("frame-ancestors 'self'");
  expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/);
  // A second request is a second nonce: a reused one would let a cached page's script through.
  const second = await page.request.get('/ar');
  expect(second.headers()['content-security-policy']).not.toBe(policy);

  // The lesson that carries an embed-sim block: the frame may run scripts and may not be same-origin with us.
  await page.goto('/ar/lessons/zz-qa-fixture');
  const frame = page.locator('iframe');
  if (await frame.count()) {
    const sandbox = await frame.first().getAttribute('sandbox');
    expect(sandbox ?? '').toContain('allow-scripts');
    expect(sandbox ?? '').not.toContain('allow-same-origin');
  }
});
