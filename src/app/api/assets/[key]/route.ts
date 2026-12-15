/**
 * Serving one stored image.
 *
 * The response carries the type the upload proved (never a guess from the extension) and
 * `x-content-type-options: nosniff`, so a file that lies about itself cannot be read as anything but
 * what it was accepted as. SVG never reaches here: `acceptImage` refuses it at upload.
 */
import { assetHeaders } from '@/modules/assets/rules';
import { readAsset } from '@/modules/assets/store';

export async function GET(
  _request: Request,
  { params }: { readonly params: Promise<{ readonly key: string }> },
): Promise<Response> {
  const { key } = await params;
  const found = await readAsset(key);
  if (!found) return new Response('not found', { status: 404 });
  // A Buffer is a BodyInit; a Uint8Array view of one is not, in this TypeScript version.
  return new Response(Buffer.from(found.bytes), { status: 200, headers: assetHeaders(found.rule) });
}
