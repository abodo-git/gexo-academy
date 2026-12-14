/**
 * Arabic text, reduced to what a person meant.
 *
 * Two answers that differ only in tashkeel, in which alef was typed, in a taa marbuta versus a
 * haa, or in a tatweel, are the same answer. Comparing the raw strings marks a right answer wrong
 * for a spelling difference the keyboard chose, not the learner.
 *
 * It is deliberately conservative: it does not stem, does not drop the definite article, and does
 * not touch digits, so "3" and "٣" stay different here and are handled where numbers are compared.
 */

/** Harakat and Quranic marks, plus the tatweel that only stretches a word. */
const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

export function normaliseArabic(input: string): string {
  return input
    .normalize('NFC')
    .replace(MARKS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** Is this the same answer, as a person would judge it? */
export function sameAnswer(given: string, expected: string): boolean {
  return normaliseArabic(given) === normaliseArabic(expected);
}
