import { NextResponse } from 'next/server';
import { signedAssetUrl } from '@/modules/assets/signed-url';

/**
 * Development and test only: a signed link for a key, so a spec can ask for one without holding the app's secret.
 *
 * The route under test refuses a link it did not sign, and a browser test cannot sign one - the secret belongs to the
 * server. This is the fourth seam of the same kind (`/api/dev/outbox`, `/api/dev/log-tail`, `/api/dev/sessions`): an
 * endpoint that answers a test's question and answers 404 in production.
 */
export async function GET(request: Request): Promise<NextResponse> {
  const enabled = process.env.DEV_OUTBOX === '1' || process.env.NODE_ENV !== 'production';
  if (!enabled) return NextResponse.json({ error: 'not found' }, { status: 404 });
  const query = new URL(request.url).searchParams;
  const key = query.get('key') ?? '';
  if (!key) return NextResponse.json({ error: 'key is required' }, { status: 400 });
  const ttl = Number(query.get('ttl') ?? '');
  return NextResponse.json({ url: signedAssetUrl(key, Number.isFinite(ttl) && ttl !== 0 ? ttl : undefined) });
}
