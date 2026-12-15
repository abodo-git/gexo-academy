/**
 * Uploading one image, as a plain form POST.
 *
 * Who may upload is the same rule as who may write a lesson (`lesson:create`), checked in the
 * service before a byte is stored. What the file is, is decided by `putAsset`, which sniffs the
 * first bytes: a `.png` that is really an SVG is refused here, not on the lesson page.
 */
import { redirect } from 'next/navigation';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { deleteAsset, putAsset } from '@/modules/assets/store';

export async function POST(request: Request): Promise<Response> {
  const form = await request.formData();
  const key = String(form.get('key') ?? '');
  const locale = String(form.get('locale') ?? 'ar') === 'en' ? 'en' : 'ar';
  const back = `/${locale}/editor/assets`;

  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);
  if (!can(actor, 'lesson:create')) redirect(`${back}?refused=not-allowed`);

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
