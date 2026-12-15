/**
 * The one endpoint a provider talks to. A refusal is a 400 with nothing written; a replay is a 200 with
 * nothing changed, because the provider retries and a retry must not be an error.
 */
import { registerConfiguredProviders } from '@/modules/billing/provider';
import { handleWebhook } from '@/modules/billing/webhook';

export async function POST(request: Request): Promise<Response> {
  await registerConfiguredProviders();
  const outcome = await handleWebhook(process.env.BILLING_PROVIDER ?? 'fake', request);
  if (!outcome.ok) return new Response('unverified', { status: 400 });
  return Response.json({ status: outcome.status, eventId: outcome.eventId }, { status: 200 });
}
