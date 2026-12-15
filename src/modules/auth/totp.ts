/**
 * TOTP, written here rather than driven through the plugin's HTTP endpoints.
 *
 * Why: the plugin's enable endpoint rotates the session cookie, and this app's enrolment is a plain form post with
 * no client script to carry a rotated cookie - the person ended up signed out on the very next page. The algorithm
 * is thirty lines of `node:crypto` and RFC 6238, the code is unit-tested against the RFC's own vector, and the
 * secret never leaves the server.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_DIGITS = 6;

/** A fresh secret: 20 random bytes, written in the alphabet an authenticator app accepts. */
export function generateSecret(): string {
  const bytes = randomBytes(20);
  let bits = '';
  for (const byte of bytes) bits += byte.toString(2).padStart(8, '0');
  let secret = '';
  for (let index = 0; index + 5 <= bits.length; index += 5)
    secret += BASE32[Number.parseInt(bits.slice(index, index + 5), 2)];
  return secret;
}

/** The `otpauth://` uri an authenticator reads, with the issuer and the account name in it. */
export function totpUri(secret: string, account: string, issuer = 'Gexo Academy'): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const query = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_PERIOD_SECONDS),
  });
  return `otpauth://totp/${label}?${query.toString()}`;
}

function keyOf(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/=+$/, '');
  const bits = [...clean].map((character) => BASE32.indexOf(character).toString(2).padStart(5, '0')).join('');
  const bytes: number[] = [];
  for (let index = 0; index + 8 <= bits.length; index += 8)
    bytes.push(Number.parseInt(bits.slice(index, index + 8), 2));
  return Buffer.from(bytes);
}

/** The six digits for a moment in time. Exported so a test can check it against the RFC's vector. */
export function totpAt(secret: string, atMs: number): string {
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(atMs / 1000 / TOTP_PERIOD_SECONDS), 4);
  const digest = createHmac('sha1', keyOf(secret)).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const binary =
    (((digest[offset] ?? 0) & 0x7f) << 24) |
    (((digest[offset + 1] ?? 0) & 0xff) << 16) |
    (((digest[offset + 2] ?? 0) & 0xff) << 8) |
    ((digest[offset + 3] ?? 0) & 0xff);
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

/** Does this code belong to this secret, now? One period either side, because clocks drift by seconds. */
export function verifyTotp(secret: string, code: string, atMs = Date.now()): boolean {
  const given = code.trim();
  if (!/^\d{6}$/.test(given)) return false;
  for (const shift of [-1, 0, 1]) {
    const expected = totpAt(secret, atMs + shift * TOTP_PERIOD_SECONDS * 1000);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(given, 'utf8');
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}

/** Ten backup codes, each eight characters: enough to get back in, few enough to write on paper. */
export function backupCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(5);
    return [...bytes].map((byte) => BASE32[byte % BASE32.length]).join('');
  });
}
