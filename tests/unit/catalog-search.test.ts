/** Search's rules, pure: what a query is made of, what matches, and what a result shows. */
import { describe, expect, it } from 'vitest';
import { matches, queryWords, snippetFor } from '@/modules/catalog/search';

describe('a search query', () => {
  it('is folded, so a reader typing without hamza still finds the word', () => {
    expect(queryWords('الإعداد')).toEqual(['الاعداد']);
    expect(queryWords('صفحه')).toEqual(['صفحه']);
  });

  it('drops single letters and repeats, and never grows past six words', () => {
    expect(queryWords('  أ  ب  الهدف الهدف ')).toEqual(['الهدف']);
    expect(queryWords('one two three four five six seven eight')).toHaveLength(6);
  });

  it('is empty when nothing usable is typed', () => {
    expect(queryWords('   ')).toEqual([]);
    expect(queryWords('a b c')).toEqual([]);
  });
});

describe('matching a lesson', () => {
  it('wants every word of the query, in any order', () => {
    expect(matches('حدد هدفًا واحدًا واضحًا', queryWords('واضحا هدفا'))).toBe(true);
    expect(matches('حدد هدفًا واحدًا واضحًا', queryWords('واضحا ميزانية'))).toBe(false);
  });

  it('finds a word in the middle of another, because Arabic attaches prefixes', () => {
    expect(matches('والهدف واحد', queryWords('الهدف'))).toBe(true);
  });
});

describe('a result snippet', () => {
  it('shows the words around the match', () => {
    const body = `${'كلمة '.repeat(30)}الميزانية الشهرية${' كلمة'.repeat(30)}`;
    const snippet = snippetFor(body, queryWords('الميزانية'), 'الملخّص');
    expect(snippet).toContain('الميزانية');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
  });

  it('falls back to the summary when the title is what matched', () => {
    expect(snippetFor('نصّ لا يحمل الكلمة', queryWords('عنوان'), 'الملخّص')).toBe('الملخّص');
  });
});
