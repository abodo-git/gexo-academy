import { describe, expect, it } from 'vitest';
import { acceptImage, assetHeaders, MAX_IMAGE_BYTES, ruleFor, sniffImage } from '@/modules/assets/rules';

function bytes(head: readonly number[], length = 16): Uint8Array {
  const out = new Uint8Array(length);
  head.forEach((value, at) => {
    out[at] = value;
  });
  return out;
}

/** The three types we serve, one file that lies about its type, and an SVG that must never pass. */
describe('what counts as an image', () => {
  it('recognises png, jpeg and webp by their bytes', () => {
    expect(sniffImage(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(sniffImage(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffImage(bytes([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]))).toBe('webp');
  });

  it('refuses a file whose bytes are not an image, whatever it is called', () => {
    const html = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    expect(sniffImage(html)).toBeNull();
    expect(acceptImage(html)).toEqual({ ok: false, reason: 'not-an-image' });
    // SVG is a document that can carry script: it is refused by name, not by accident.
    expect(sniffImage(new TextEncoder().encode('<svg></svg>'))).toBeNull();
  });

  it('refuses an empty file and one over the cap', () => {
    expect(acceptImage(new Uint8Array(0))).toEqual({ ok: false, reason: 'empty' });
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big[0] = 0x89;
    expect(acceptImage(big)).toEqual({ ok: false, reason: 'too-large' });
  });

  it('serves the type it proved, with no sniffing on top', () => {
    const headers = assetHeaders(ruleFor('png'));
    expect(headers['content-type']).toBe('image/png');
    expect(headers['x-content-type-options']).toBe('nosniff');
  });
});
