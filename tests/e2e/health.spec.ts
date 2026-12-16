import { expect, ownedBy, test } from './fixtures';

/** The probe a load balancer uses: 200 only when the database answers, and nothing about the deployment in the body. */
test('the health check answers with the database, and says nothing else', async ({ page }) => {
  ownedBy('desktop');

  const response = await page.request.get('/api/health');
  expect(response.status()).toBe(200);
  const body = (await response.json()) as Record<string, unknown>;
  expect(body).toEqual({ status: 'ok' });
  // A probe that names a version, a host or a count is a probe that tells a stranger about the deployment.
  expect(Object.keys(body)).toEqual(['status']);
});
