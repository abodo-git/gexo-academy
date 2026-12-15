/** TOTP against the RFC's own vector, so the six digits are the digits an authenticator would show. */
import { describe, expect, it } from 'vitest';
import {
  BACKUP_CODE_LENGTH,
  backupCodes,
  findBackupCode,
  generateSecret,
  hashBackupCode,
  normalizeBackupCode,
  totpAt,
  totpStep,
  totpUri,
  verifyTotp,
  verifyTotpStep,
} from '@/modules/auth/totp';

// RFC 6238, appendix B: the SHA-1 secret is "12345678901234567890" in base32, and the code at T=59s is 94287082
// truncated to six digits.
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

describe('TOTP', () => {
  it('reproduces the RFC vector', () => {
    expect(totpAt(RFC_SECRET, 59_000)).toBe('287082');
    expect(totpAt(RFC_SECRET, 1_111_111_109_000)).toBe('081804');
  });

  it('accepts the code for now and one period either side, and nothing else', () => {
    const at = 1_700_000_000_000;
    const code = totpAt(RFC_SECRET, at);
    expect(verifyTotp(RFC_SECRET, code, at)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, at + 25_000)).toBe(true);
    expect(verifyTotp(RFC_SECRET, code, at + 61_000)).toBe(false);
    expect(verifyTotp(RFC_SECRET, '000000', at)).toBe(false);
    expect(verifyTotp(RFC_SECRET, '12345', at)).toBe(false);
  });

  it('mints a secret an authenticator accepts, and a uri that carries it', () => {
    const secret = generateSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    const uri = totpUri(secret, 'owner@sample.invalid');
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    expect(new URL(uri).searchParams.get('secret')).toBe(secret);
    expect(new URL(uri).searchParams.get('issuer')).toBe('Gexo Academy');
  });

  it('mints ten distinct backup codes of ten characters', () => {
    const codes = backupCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toHaveLength(BACKUP_CODE_LENGTH);
  });

  // The step is what makes a code single-use: the caller records it and refuses a step it has already accepted.
  it('names the step a code belongs to, and the step does not move inside its own window', () => {
    const at = 1_700_000_000_000;
    const step = totpStep(at);
    const code = totpAt(RFC_SECRET, at);
    expect(verifyTotpStep(RFC_SECRET, code, at)).toBe(step);
    // Later in the same window it is the same code, so it answers with the same step: the step names the code,
    // not the moment it was submitted, and that is what makes a second submission recognisable as a reuse.
    expect(verifyTotpStep(RFC_SECRET, code, at + 20_000)).toBe(step);
    // One window later the old code is two steps away and is gone; the next window's code, typed early, is its own.
    expect(verifyTotpStep(RFC_SECRET, code, at + 40_000)).toBe(null);
    expect(verifyTotpStep(RFC_SECRET, totpAt(RFC_SECRET, at + 30_000), at)).toBe(step + 1);
    expect(verifyTotpStep(RFC_SECRET, '000000', at)).toBe(null);
  });

  it('keeps a backup code only as a hash, and finds it again through the pepper', () => {
    const pepper = 'a'.repeat(32);
    const [code] = backupCodes(1) as [string];
    const hash = hashBackupCode(code, pepper);
    expect(hash).not.toContain(code);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const hashes = [hashBackupCode('AAAAAAAAAA', pepper), hash];
    expect(findBackupCode(hashes, code, pepper)).toBe(1);
    // A person types it however they like: lower case and a dash are the same code.
    expect(findBackupCode(hashes, `${code.slice(0, 5).toLowerCase()}-${code.slice(5)}`, pepper)).toBe(1);
    expect(findBackupCode(hashes, 'BBBBBBBBBB', pepper)).toBe(-1);
    // The pepper is part of the answer: the same code under another server secret matches nothing.
    expect(findBackupCode(hashes, code, 'b'.repeat(32))).toBe(-1);
  });

  it('normalises what a person types without changing the code', () => {
    expect(normalizeBackupCode(' abcd-efgh ')).toBe('ABCDEFGH');
  });
});
