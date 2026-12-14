import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { attemptWritesOutsideTheWriter, publicQuestion, type SourceFile } from '@/modules/assessment/bank';

/** The rule the acceptance names, as a test: what a page is given has no answer in it. */
describe('what a page may see of a question', () => {
  it('gives the choices and not which one is right', () => {
    const shown = publicQuestion({
      id: 'q1',
      prompt: 'أيّها صحيح؟',
      payload: { kind: 'single', options: ['أ', 'ب'], answer: 1 },
    });
    expect(shown).toEqual({ id: 'q1', kind: 'single', prompt: 'أيّها صحيح؟', options: ['أ', 'ب'] });
    expect(JSON.stringify(shown)).not.toContain('answer');
    expect(JSON.stringify(shown)).not.toContain('"1"');
  });

  it('gives the pairs of a match question without saying which pairs with which', () => {
    const shown = publicQuestion({
      id: 'q2',
      prompt: 'طابق',
      payload: {
        kind: 'match',
        pairs: [
          { left: 'أ', right: '2' },
          { left: 'ب', right: '1' },
        ],
      },
    });
    expect(shown?.left).toEqual(['أ', 'ب']);
    expect(shown?.right).toEqual(['1', '2']);
    // The pairing itself is the answer, and it is not in the payload.
    expect(JSON.stringify(shown)).not.toContain('"left":"أ","right":"2"');
  });

  it('gives nothing but the prompt for the kinds whose answer is a value', () => {
    for (const payload of [
      { kind: 'short', accepted: ['مدرسة'] },
      { kind: 'numeric', answer: 42 },
      { kind: 'true-false', answer: true },
    ]) {
      const shown = publicQuestion({ id: 'q3', prompt: '؟', payload });
      expect(shown).toEqual({ id: 'q3', kind: payload.kind, prompt: '؟' });
    }
  });

  it('returns null rather than half a question', () => {
    expect(publicQuestion({ id: 'q4', prompt: '؟', payload: { nothing: true } })).toBeNull();
  });
});

describe('the attempts table has one writer', () => {
  function sourceFiles(dir = 'src'): SourceFile[] {
    const out: SourceFile[] = [];
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
      else if (path.endsWith('.ts') || path.endsWith('.tsx'))
        out.push({ path, text: readFileSync(path, 'utf8') });
    }
    return out;
  }

  it('catches a second writer it did not know about', () => {
    const invented: SourceFile[] = [
      { path: 'src/app/x/quick.ts', text: 'await db.insert(questionAttempts).values({ correct: true });' },
    ];
    expect(attemptWritesOutsideTheWriter(invented)).toEqual(['src/app/x/quick.ts']);
  });

  it('finds no second writer in the real tree', () => {
    expect(attemptWritesOutsideTheWriter(sourceFiles())).toEqual([]);
  });
});
