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

/** The step a moment belongs to: which thirty-second window a code is for. */
export function totpStep(atMs = Date.now()): number {
  return Math.floor(atMs / 1000 / TOTP_PERIOD_SECONDS);
}

/**
 * Which step this code belongs to, or null.
 *
 * One period either side, because a phone's clock drifts by seconds - and no more than one, because every extra
 * step is another thirty seconds in which a code someone glimpsed still works.
 *
 * It answers with the step rather than a yes, so the caller can refuse a step it has already accepted: a boolean
 * here would leave the same code usable for the rest of its window, and nothing downstream could tell.
 */
export function verifyTotpStep(secret: string, code: string, atMs = Date.now()): number | null {
  const given = code.trim();
  if (!/^\d{6}$/.test(given)) return null;
  const now = totpStep(atMs);
  const b = Buffer.from(given, 'utf8');
  let matched: number | null = null;
  // Every candidate is compared even after a match, so the time taken does not say which step won.
  for (const shift of [-1, 0, 1]) {
    const step = now + shift;
    const expected = Buffer.from(totpAt(secret, step * TOTP_PERIOD_SECONDS * 1000), 'utf8');
    if (expected.length === b.length && timingSafeEqual(expected, b) && matched === null) matched = step;
  }
  return matched;
}

/** Does this code belong to this secret, now? Kept for the callers that only need the answer. */
export function verifyTotp(secret: string, code: string, atMs = Date.now()): boolean {
  return verifyTotpStep(secret, code, atMs) !== null;
}

/**
 * Ten backup codes, each ten characters of the same alphabet: enough to get back in, few enough to write on paper.
 *
 * Ten characters is fifty bits, not the forty that eight would give: these are the one thing that works when the
 * phone is gone, so the space they are guessed from is worth doubling four times over.
 */
export const BACKUP_CODE_LENGTH = 10;

export function backupCodes(count = 10): string[] {
  return Array.from({ length: count }, () => {
    const bytes = randomBytes(BACKUP_CODE_LENGTH);
    // 256 is a multiple of 32, so taking the byte modulo the alphabet does not favour any character.
    return [...bytes].map((byte) => BASE32[byte % BASE32.length]).join('');
  });
}

/** What a person types, made comparable: case and dashes are a courtesy, not part of the code. */
export function normalizeBackupCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z2-7]/g, '');
}

/**
 * A backup code as the database keeps it: an HMAC under the server's own secret, never the code itself.
 *
 * Plain SHA-256 would not be enough - fifty bits is small enough to walk offline - so the pepper is the thing an
 * attacker with a copy of the table does not have.
 */
export function hashBackupCode(code: string, pepper: string): string {
  return createHmac('sha256', pepper).update(normalizeBackupCode(code)).digest('hex');
}

/** Which stored hash this input matches, or -1. Every hash is compared, so the time taken says nothing. */
export function findBackupCode(hashes: readonly string[], input: string, pepper: string): number {
  const given = Buffer.from(hashBackupCode(input, pepper), 'utf8');
  let found = -1;
  hashes.forEach((hash, index) => {
    const stored = Buffer.from(hash, 'utf8');
    if (stored.length === given.length && timingSafeEqual(stored, given) && found === -1) found = index;
  });
  return found;
}
