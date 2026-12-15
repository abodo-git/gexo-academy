/** A certificate's public code and its printed serial: the two things a stranger reads off the page. */
import { describe, expect, it } from 'vitest';
import { CODE_LENGTH, formatSerial, isCode, newCode } from '@/modules/certificates/service';

describe('a certificate code', () => {
  it('is the length and alphabet we print', () => {
    const code = newCode();
    expect(code).toHaveLength(CODE_LENGTH);
    expect(isCode(code)).toBe(true);
  });

  it('never spells a word and never carries a look-alike character', () => {
    // Every character of two hundred codes, not one draw: a single code says nothing about the alphabet.
    const used = new Set(
      Array.from({ length: 200 }, () => newCode())
        .join('')
        .split(''),
    );
    for (const character of used) expect('AEIOU01OIL'.includes(character)).toBe(false);
  });

  it('is not the same code twice', () => {
    const codes = new Set(Array.from({ length: 200 }, () => newCode()));
    expect(codes.size).toBe(200);
  });

  it('refuses anything that is not one of ours, before any query', () => {
    for (const bad of ['', 'short', 'lowercase23', 'AAAAAAAAAA', '23456789BCDEFGHJKLM'.slice(0, 11)]) {
      expect(isCode(bad)).toBe(false);
    }
    expect(isCode('23456789BC')).toBe(true);
  });
});

describe('a serial', () => {
  it('prints the year it was issued and the number the sequence gave, padded', () => {
    expect(formatSerial(42, new Date('2026-12-15T10:00:00Z'))).toBe('GX-2026-000042');
    expect(formatSerial(1_234_567, new Date('2027-01-02T00:00:00Z'))).toBe('GX-2027-1234567');
  });
});
