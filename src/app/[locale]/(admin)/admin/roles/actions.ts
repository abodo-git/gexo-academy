'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getActor } from '@/lib/session';
import { grantRole, grantRoleByEmail, revokeRole } from '@/modules/admin/roles';

/** The two ways a role changes, and neither of them decides anything: the module does, and the
 *  page prints what the table says afterwards. */
export async function grantRoleAction(formData: FormData): Promise<void> {
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const userId = String(formData.get('userId') ?? '');
  const role = String(formData.get('role') ?? '');
  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');

  const result = await grantRole(actor, userId, role);
  revalidatePath('/' + locale + '/admin/roles');
  redirect('/' + locale + '/admin/roles?done=' + (result.ok ? 'granted' : result.reason));
}

export async function grantRoleByEmailAction(formData: FormData): Promise<void> {
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const email = String(formData.get('email') ?? '');
  const role = String(formData.get('role') ?? '');
  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');

  const result = await grantRoleByEmail(actor, email, role);
  revalidatePath('/' + locale + '/admin/roles');
  redirect('/' + locale + '/admin/roles?done=' + (result.ok ? 'granted' : result.reason));
}

export async function revokeRoleAction(formData: FormData): Promise<void> {
  const locale = String(formData.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const userId = String(formData.get('userId') ?? '');
  const role = String(formData.get('role') ?? '');
  const actor = await getActor();
  if (!actor) redirect('/' + locale + '/login');

  const result = await revokeRole(actor, userId, role);
  revalidatePath('/' + locale + '/admin/roles');
  redirect('/' + locale + '/admin/roles?done=' + (result.ok ? 'revoked' : result.reason));
}
