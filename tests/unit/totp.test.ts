/** TOTP against the RFC's own vector, so the six digits are the digits an authenticator would show. */
import { describe, expect, it } from 'vitest';
import { backupCodes, generateSecret, totpAt, totpUri, verifyTotp } from '@/modules/auth/totp';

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

  it('mints ten distinct backup codes', () => {
    const codes = backupCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
  });
});
