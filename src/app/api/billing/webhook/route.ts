/**
 * The one endpoint a provider talks to. A refusal is a 400 with nothing written; a replay is a 200 with
 * nothing changed, because the provider retries and a retry must not be an error.
 */
import { hit } from '@/lib/rate-limit';
import { registerConfiguredProviders } from '@/modules/billing/provider';
import { handleWebhook } from '@/modules/billing/webhook';

/** Sixty a minute from one address is far more than any provider sends and far less than a loop needs. The limit
 *  is checked before the signature is verified, because verifying is work a stranger should not be able to ask
 *  for without end. Past it the answer is 429 and nothing is written. */
export const WEBHOOK_LIMIT = { limit: 60, windowMs: 60_000 } as const;

export async function POST(request: Request): Promise<Response> {
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const decision = hit(`webhook:${address}`, WEBHOOK_LIMIT.limit, WEBHOOK_LIMIT.windowMs);
  if (!decision.allowed) {
    return new Response('too many requests', {
      status: 429,
      headers: { 'retry-after': String(decision.retryAfter) },
    });
  }

  await registerConfiguredProviders();
  const outcome = await handleWebhook(process.env.BILLING_PROVIDER ?? 'fake', request);
  if (!outcome.ok) return new Response('unverified', { status: 400 });
  return Response.json({ status: outcome.status, eventId: outcome.eventId }, { status: 200 });
}
