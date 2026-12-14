import { describe, expect, it } from 'vitest';
import type { Lesson } from '@/content/lesson/schema';
import {
  fileProblem,
  initialStatus,
  reviewProblem,
  validMissingCriteria,
} from '@/modules/lessons/proof-rules';

type Proof = Lesson['prove'];

function proof(overrides: Partial<Proof>): Proof {
  return {
    kind: 'screenshot',
    prompt: 'أرسل لقطة.',
    checklist: ['معيار'],
    review: 'manual',
    ...overrides,
  } as Proof;
}

const file = (bytes: number, mime = 'application/pdf', filename = 'x.pdf') => ({ bytes, mime, filename });

describe('what a file proof accepts', () => {
  it('accepts a type and size inside the block, and refuses one outside', () => {
    const fileProof = proof({ kind: 'file', review: 'manual', accept: { types: ['pdf'], maxMB: 5 } });
    expect(fileProblem(fileProof, file(1024))).toBeNull();
    expect(fileProblem(fileProof, file(1024, 'image/png', 'x.png'))?.problem).toBe('file-type');
    expect(fileProblem(fileProof, file(6 * 1024 * 1024))?.problem).toBe('file-size');
  });

  it('refuses an empty file, because an empty file is not a proof', () => {
    const fileProof = proof({ kind: 'file', review: 'manual', accept: { types: ['pdf'], maxMB: 5 } });
    expect(fileProblem(fileProof, file(0))?.problem).toBe('file-empty');
  });

  it('matches a mime type as well as an extension', () => {
    const fileProof = proof({
      kind: 'file',
      review: 'manual',
      accept: { types: ['application/pdf'], maxMB: 5 },
    });
    expect(fileProblem(fileProof, file(10, 'application/pdf', 'anything'))).toBeNull();
  });
});

describe('the status a submission starts with', () => {
  it('sends a valid manual proof to a person', () => {
    const manual = proof({ kind: 'file', review: 'manual', accept: { types: ['pdf'], maxMB: 5 } });
    expect(initialStatus(manual, { file: file(1024) }).status).toBe('needs_review');
  });

  it('refuses a file the block does not accept even when a person would review it', () => {
    const manual = proof({ kind: 'file', review: 'manual', accept: { types: ['pdf'], maxMB: 5 } });
    expect(initialStatus(manual, { file: file(1024, 'application/x-msdownload', 'x.exe') })).toMatchObject({
      status: 'redo',
      problem: 'file-type',
    });
  });

  it('accepts mechanically only what it can actually check', () => {
    const autoFile = proof({ kind: 'file', review: 'auto', accept: { types: ['pdf'], maxMB: 5 } });
    expect(initialStatus(autoFile, { file: file(1024) }).status).toBe('auto_ok');

    const badFile = proof({ kind: 'file', review: 'auto', accept: { types: ['pdf'], maxMB: 5 } });
    expect(initialStatus(badFile, { file: file(1024, 'image/png', 'x.png') }).status).toBe('redo');
  });

  it('refuses a link that did not answer rather than calling it verified', () => {
    const autoLink = proof({ kind: 'link', review: 'auto' });
    expect(initialStatus(autoLink, { file: null, linkAnswers: true }).status).toBe('auto_ok');
    expect(initialStatus(autoLink, { file: null, linkAnswers: false }).status).toBe('redo');
  });

  it('sends a classification proof to a person, because there is no answer key to compare', () => {
    const autoClassify = proof({ kind: 'classification', review: 'auto' });
    expect(initialStatus(autoClassify, { file: null }).status).toBe('needs_review');
  });

  it('records a self-checked proof as submitted, not as accepted', () => {
    const self = proof({ kind: 'text', review: 'self' });
    expect(initialStatus(self, { file: null }).status).toBe('submitted');
  });
});

describe('a person deciding', () => {
  it('accepts with no note: the decision is the note', () => {
    expect(reviewProblem('accept', '')).toBeNull();
  });

  it('refuses a redo with no reason, and with whitespace for a reason', () => {
    expect(reviewProblem('redo', '')).toBe('feedback-missing');
    expect(reviewProblem('redo', '   \n  ')).toBe('feedback-missing');
  });

  it('allows a redo that says what to change', () => {
    expect(reviewProblem('redo', 'الجملة بلا موعد')).toBeNull();
  });
});

describe('the criteria a reviewer may mark missing', () => {
  const checklist = ['فيها فعل يفهمه غيرك', 'فيها رقم', 'فيها موعد بتاريخ'];

  it('keeps the lesson order, whatever order the form sent', () => {
    expect(validMissingCriteria(checklist, ['فيها موعد بتاريخ', 'فيها رقم'])).toEqual([
      'فيها رقم',
      'فيها موعد بتاريخ',
    ]);
  });

  it('refuses a sentence the lesson never carried', () => {
    expect(validMissingCriteria(checklist, ['شيء لم يكتبه أحد'])).toEqual([]);
  });

  it('drops duplicates', () => {
    expect(validMissingCriteria(checklist, ['فيها رقم', 'فيها رقم'])).toEqual(['فيها رقم']);
  });
});
