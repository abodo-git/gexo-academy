/**
 * The server side of "buy this": signed in, an active price, and a hosted checkout URL back.
 *
 * Nothing is charged here and no access is granted here: the provider hosts the payment, and the
 * webhook creates the entitlement. A learner who is not signed in is sent to the login page instead of
 * to a checkout that would belong to nobody.
 */
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';
import { startCheckout } from '@/modules/billing/checkout';
import { providerFor, registerConfiguredProviders } from '@/modules/billing/provider';

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const priceId = String(form.get('priceId') ?? '');
  const couponCode = String(form.get('couponCode') ?? '');
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';

  // The providers this deployment can use: the fake always, the signed test provider only when the gate
  // set its secret. Registered here as well as in the webhook, because a route is its own entry point.
  await registerConfiguredProviders();

  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);

  const origin = new URL(request.url).origin;
  const outcome = await startCheckout(
    providerFor(process.env.BILLING_PROVIDER ?? 'fake'),
    { userId: actor.email, priceId, ...(couponCode ? { couponCode } : {}) },
    { successUrl: `${origin}/${locale}/subscribe/done`, cancelUrl: `${origin}/${locale}/subscribe` },
  );

  if (!outcome.ok) redirect(`/${locale}/subscribe?refused=${outcome.reason}`);
  redirect(outcome.url.startsWith('http') ? outcome.url : `${origin}${outcome.url}`);
}
