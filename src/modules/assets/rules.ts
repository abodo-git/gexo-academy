/**
 * What an image is, decided by its bytes rather than by what the upload claimed.
 *
 * The block registry refuses anything that is not a block; this is the same rule for files. A file
 * that says `image/png` and starts with something else is not an image, and the lesson page is not
 * the place to find that out. SVG is deliberately absent: it is a document that can carry script,
 * and serving one from our own origin is the shortest path to an XSS on every lesson page.
 */

export type ImageKind = 'png' | 'jpeg' | 'webp';

export interface ImageRule {
  readonly kind: ImageKind;
  readonly mime: 'image/png' | 'image/jpeg' | 'image/webp';
  readonly extension: 'png' | 'jpg' | 'webp';
}

const RULES: readonly ImageRule[] = [
  { kind: 'png', mime: 'image/png', extension: 'png' },
  { kind: 'jpeg', mime: 'image/jpeg', extension: 'jpg' },
  { kind: 'webp', mime: 'image/webp', extension: 'webp' },
];

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

function startsWith(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false;
  return signature.every((value, at) => bytes[at] === value);
}

/** The kind a file's first bytes prove, or null when they prove nothing we accept. */
export function sniffImage(bytes: Uint8Array): ImageKind | null {
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  // JPEG: FF D8 FF
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'jpeg';
  // WebP: "RIFF" .... "WEBP"
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    bytes.length >= 12 &&
    startsWith(bytes.slice(8), [0x57, 0x45, 0x42, 0x50])
  ) {
    return 'webp';
  }
  return null;
}

export function ruleFor(kind: ImageKind): ImageRule {
  const rule = RULES.find((candidate) => candidate.kind === kind);
  if (!rule) throw new Error('no rule for ' + kind);
  return rule;
}

export type Refusal = 'too-large' | 'not-an-image' | 'empty';

/** Why an upload is refused, or the rule that accepts it. */
export function acceptImage(
  bytes: Uint8Array,
): { readonly ok: true; readonly rule: ImageRule } | { readonly ok: false; readonly reason: Refusal } {
  if (bytes.length === 0) return { ok: false, reason: 'empty' };
  if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, reason: 'too-large' };
  const kind = sniffImage(bytes);
  if (!kind) return { ok: false, reason: 'not-an-image' };
  return { ok: true, rule: ruleFor(kind) };
}

/** The headers every served asset carries: the type we proved, and no sniffing on top of it. */
export function assetHeaders(rule: ImageRule): Record<string, string> {
  return {
    'content-type': rule.mime,
    'x-content-type-options': 'nosniff',
    'content-disposition': 'inline',
    'cache-control': 'public, max-age=31536000, immutable',
  };
}
