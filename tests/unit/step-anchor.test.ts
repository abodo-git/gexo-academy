/** Landing on a step in the source: the id the importer assigned, found again by the same functions it used. */
import { describe, expect, it } from 'vitest';
import { findStepLine, lineRange } from '@/modules/content/step-anchor';
import { titleHash } from '@/modules/lessons/steps';

const SOURCE = `---
title: درس
---

## اقرأ

نص.

## افعل

### انقل الملفات

خطوة أولى.

### اكتب الهدف {#goal-sentence}

خطوة ثانية.
`;

describe('finding a step in the source', () => {
  it('finds a step by the hash of its title', () => {
    expect(findStepLine(SOURCE, titleHash('انقل الملفات'))).toBe(11);
  });

  it('finds a step by the id the author wrote', () => {
    expect(findStepLine(SOURCE, 'goal-sentence')).toBe(15);
  });

  it('answers null for a step the source no longer has, rather than the nearest heading', () => {
    expect(findStepLine(SOURCE, titleHash('خطوة حُذفت'))).toBe(null);
    expect(findStepLine(SOURCE, 'no-such-step')).toBe(null);
  });

  it('selects exactly the line, for a textarea to put the cursor on', () => {
    const { start, end } = lineRange(SOURCE, 11);
    expect(SOURCE.slice(start, end)).toBe('### انقل الملفات');
    // Out of range is clamped rather than thrown: a stale line number is not a reason to break the page.
    expect(lineRange(SOURCE, 9_999).end).toBe(SOURCE.length);
  });
});
