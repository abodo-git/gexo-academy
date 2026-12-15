/**
 * The words a learner can read, pulled out of a lesson's blocks.
 *
 * Search needs the prose, and the prose lives in a typed block tree rather than a string column. Walking the
 * tree for its strings is deliberately dumb: a new block joins search the day it ships, without a second
 * place to remember. Structural keys (a block's type, an image's src, a link's href) are skipped, because
 * matching a URL would tell a reader they found a sentence they cannot see.
 */
const STRUCTURAL = new Set(['type', 'src', 'href', 'poster', 'lang', 'tone', 'variant', 'align', 'id']);

/** Every string inside the value, joined, with the structural keys left out. */
export function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(textOf).join(' ');
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !STRUCTURAL.has(key))
      .map(([, child]) => textOf(child))
      .join(' ');
  }
  return '';
}

/** Collapse the whitespace a tree walk leaves behind, so a snippet reads like a sentence. */
export function squeeze(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Arabic-aware folding: a reader typing «صفحه» should find «صفحة» and «صفحَة». */
export function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}
