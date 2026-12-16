/**
 * Serving one stored image.
 *
 * The response carries the type the upload proved (never a guess from the extension) and
 * `x-content-type-options: nosniff`, so a file that lies about itself cannot be read as anything but
 * what it was accepted as. SVG never reaches here: `acceptImage` refuses it at upload.
 */
import { assetHeaders } from '@/modules/assets/rules';
import { assetSignatureVerdict } from '@/modules/assets/signed-url';
import { readAsset } from '@/modules/assets/store';

export async function GET(
  request: Request,
  { params }: { readonly params: Promise<{ readonly key: string }> },
): Promise<Response> {
  const { key } = await params;
  // A key is written in a lesson's blocks and printed in the editor, so it is not a secret: the signature and the
  // expiry are what make a link. `src/modules/assets/signed-url.ts` says why, and the 403 is the same answer for a
  // missing, forged and expired signature - a stranger learns nothing about which one they got wrong.
  const query = new URL(request.url).searchParams;
  const verdict = assetSignatureVerdict(key, query.get('exp'), query.get('sig'));
  if (verdict !== 'ok') return new Response('forbidden', { status: 403 });
  const found = await readAsset(key);
  if (!found) return new Response('not found', { status: 404 });
  // A Buffer is a BodyInit; a Uint8Array view of one is not, in this TypeScript version.
  return new Response(Buffer.from(found.bytes), { status: 200, headers: assetHeaders(found.rule) });
}
