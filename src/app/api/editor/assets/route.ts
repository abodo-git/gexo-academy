/**
 * Uploading one image, as a plain form POST.
 *
 * Who may upload is the same rule as who may write a lesson (`lesson:create`), checked in the
 * service before a byte is stored. What the file is, is decided by `putAsset`, which sniffs the
 * first bytes: a `.png` that is really an SVG is refused here, not on the lesson page.
 */
import { redirect } from 'next/navigation';
import { can } from '@/lib/policy';
import { hit } from '@/lib/rate-limit';
import { getActor } from '@/lib/session';
import { deleteAsset, putAsset } from '@/modules/assets/store';

/** Uploads per person per minute. */
export const UPLOAD_LIMIT = { limit: 30, windowMs: 60_000 } as const;

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const key = String(form.get('key') ?? '');
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const back = `/${locale}/editor/assets`;

  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);
  if (!can(actor, 'lesson:create')) redirect(`${back}?refused=not-allowed`);

  // Storage costs money, so an upload loop is throttled by the person rather than the address: thirty a minute is
  // more than an editor uploads and far less than a script needs.
  const decision = hit(`upload:${actor.id}`, UPLOAD_LIMIT.limit, UPLOAD_LIMIT.windowMs);
  if (!decision.allowed) redirect(`${back}?refused=too-many`);

  // Deleting is the same form, with an intent: one route, so the permission check above is the only
  // place that decides who may change an image.
  if (String(form.get('intent') ?? '') === 'delete') {
    const removed = await deleteAsset(key);
    if (removed.ok) redirect(`${back}?done=deleted&key=${key}`);
    const named = removed.lessons.join(' · ');
    redirect(
      `${back}?refused=${removed.reason}&key=${encodeURIComponent(key)}&lessons=${encodeURIComponent(named)}`,
    );
  }

  const file = form.get('file');
  if (!(file instanceof File)) redirect(`${back}?refused=empty`);
  const bytes = new Uint8Array(await file.arrayBuffer());

  const stored = await putAsset(key, bytes, actor.email);
  redirect(`${back}?done=${stored.ok ? `stored&key=${stored.asset.key}` : stored.reason}`);
}
