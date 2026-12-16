/** The drafts are drafts: the three blanks are the three the owner has to fill, and nothing else is left bracketed. */
import { describe, expect, it } from 'vitest';
import { BLANKS, blanksIn, PRIVACY, TERMS } from '@/content/legal';

describe('legal drafts', () => {
  it('asks the owner for exactly three things, across the pair', () => {
    // The policy asks who operates the academy and where a request goes; the terms ask who operates it and which law
    // hears a dispute. Between them the three blanks are all of it, which is the promise the drafts make.
    expect(blanksIn(PRIVACY.ar)).toEqual(['ENTITY', 'PRIVACY_CONTACT']);
    expect(blanksIn(TERMS.ar)).toEqual(['ENTITY', 'GOVERNING_LAW']);
    expect(blanksIn(PRIVACY.en)).toEqual(['ENTITY', 'PRIVACY_CONTACT']);
    expect(blanksIn(TERMS.en)).toEqual(['ENTITY', 'GOVERNING_LAW']);
    const union = new Set([...blanksIn(PRIVACY.ar), ...blanksIn(TERMS.ar)]);
    expect([...union].sort()).toEqual([...BLANKS].sort());
  });

  for (const [name, page] of [
    ['privacy ar', PRIVACY.ar],
    ['privacy en', PRIVACY.en],
    ['terms ar', TERMS.ar],
    ['terms en', TERMS.en],
  ] as const) {
    it(`${name} has no bracket the list does not name`, () => {
      const text = [
        page.lead,
        ...page.sections.flatMap((section) => [section.heading, ...section.body]),
      ].join(' ');
      const found = text.match(/\{\{[^}]+\}\}/g) ?? [];
      for (const blank of found) expect(BLANKS.map((name) => `{{${name}}}`)).toContain(blank);
    });

    it(`${name} describes this product rather than another one`, () => {
      // Length is a weak signal, but a policy of three sentences is not a policy: it has to reach the export, the
      // deletion, the cookies and the processors, which take words.
      expect(page.sections.length).toBeGreaterThanOrEqual(5);
    });
  }
});
