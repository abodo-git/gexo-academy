'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';
import { createCoupon } from '@/modules/billing/coupons';

/** Issue a coupon from the pricing page. The module decides, the page prints what the table says. */
export async function createCouponAction(formData: FormData): Promise<void> {
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);

  const result = await createCoupon(actor, {
    code: String(formData.get('code') ?? ''),
    percentOff: String(formData.get('percentOff') ?? ''),
    amountOffMinor: String(formData.get('amountOffMinor') ?? ''),
    currency: String(formData.get('currency') ?? ''),
    maxRedemptions: String(formData.get('maxRedemptions') ?? ''),
  });
  revalidatePath(`/${locale}/admin/pricing`);
  redirect(`/${locale}/admin/pricing?${result.ok ? `issued=${result.code}` : `refused=${result.reason}`}`);
}
