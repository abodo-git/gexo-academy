/**
 * The seven question types, and the one function that marks them - on the server.
 *
 * `references/05` and `10` ask for a question bank with server-side marking, and the acceptance
 * says a correct answer must not reach the client before submission. So marking is a pure function
 * here, with no database and no page: a question arrives as data, an answer arrives as data, and
 * the verdict goes back. The page never holds the key.
 *
 * Arabic short answers are compared through `normaliseArabic`, so a right answer is not marked
 * wrong for tashkeel or for which alef the keyboard produced. Numbers accept Arabic-Indic digits
 * and a tolerance where the question gives one.
 */
import { normaliseArabic } from '@/content/lmd/normalise';

export type Question =
  | { readonly kind: 'single'; readonly options: readonly string[]; readonly answer: number }
  | { readonly kind: 'multiple'; readonly options: readonly string[]; readonly answers: readonly number[] }
  | { readonly kind: 'true-false'; readonly answer: boolean }
  | { readonly kind: 'short'; readonly accepted: readonly string[] }
  | { readonly kind: 'order'; readonly items: readonly string[] }
  | { readonly kind: 'match'; readonly pairs: readonly { readonly left: string; readonly right: string }[] }
  | { readonly kind: 'numeric'; readonly answer: number; readonly tolerance?: number };

export type Answer =
  | { readonly kind: 'single'; readonly chosen: number }
  | { readonly kind: 'multiple'; readonly chosen: readonly number[] }
  | { readonly kind: 'true-false'; readonly chosen: boolean }
  | { readonly kind: 'short'; readonly text: string }
  | { readonly kind: 'order'; readonly order: readonly number[] }
  | { readonly kind: 'match'; readonly pairs: readonly { readonly left: number; readonly right: number }[] }
  | { readonly kind: 'numeric'; readonly value: number };

export interface Verdict {
  readonly correct: boolean;
  /** The right answer, sent only after a submission, so a wrong answer can teach. */
  readonly expected: string;
}

/** Arabic-Indic digits to Latin, so `٣` and `3` are the same number. */
function digitsToLatin(text: string): string {
  return text.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

export function parseNumber(text: string): number | null {
  const cleaned = digitsToLatin(text)
    .replace(/[٬,\s]/g, '')
    .replace(/٫/g, '.');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function sameSet(left: readonly number[], right: readonly number[]): boolean {
  const a = [...new Set(left)].sort((x, y) => x - y);
  const b = [...new Set(right)].sort((x, y) => x - y);
  return a.length === b.length && a.every((value, at) => value === b[at]);
}

/**
 * Mark one answer. A question and an answer of different kinds is a bug in the caller, not a wrong
 * answer: it throws rather than marking somebody wrong for it.
 */
export function markAnswer(question: Question, answer: Answer): Verdict {
  if (question.kind !== answer.kind) {
    throw new Error('question and answer disagree: ' + question.kind + ' vs ' + answer.kind);
  }

  switch (question.kind) {
    case 'single': {
      const given = (answer as { chosen: number }).chosen;
      return { correct: given === question.answer, expected: question.options[question.answer] ?? '' };
    }
    case 'multiple': {
      const given = (answer as { chosen: readonly number[] }).chosen;
      return {
        correct: sameSet(given, question.answers),
        expected: question.answers.map((index) => question.options[index] ?? '').join(' · '),
      };
    }
    case 'true-false': {
      const given = (answer as { chosen: boolean }).chosen;
      return { correct: given === question.answer, expected: question.answer ? 'صحيح' : 'خطأ' };
    }
    case 'short': {
      const given = (answer as { text: string }).text;
      const correct = question.accepted.some((one) => normaliseArabic(one) === normaliseArabic(given));
      return { correct, expected: question.accepted[0] ?? '' };
    }
    case 'order': {
      const given = (answer as { order: readonly number[] }).order;
      const correct = given.length === question.items.length && given.every((value, at) => value === at);
      return { correct, expected: question.items.join(' ← ') };
    }
    case 'match': {
      const given = (answer as { pairs: readonly { left: number; right: number }[] }).pairs;
      // Each pair must be the same index on both sides: a match question pairs position to position.
      const correct =
        given.length === question.pairs.length && given.every((pair) => pair.left === pair.right);
      return { correct, expected: question.pairs.map((pair) => pair.left + ' = ' + pair.right).join(' · ') };
    }
    case 'numeric': {
      const given = (answer as { value: number }).value;
      const tolerance = question.tolerance ?? 0;
      return {
        correct: Math.abs(given - question.answer) <= tolerance,
        expected: String(question.answer),
      };
    }
  }
}

/** Mark a short answer typed as text, without the caller having to parse it. */
export function markShort(question: Extract<Question, { kind: 'short' }>, text: string): Verdict {
  return markAnswer(question, { kind: 'short', text });
}

/** Mark a numeric answer typed as text, in either digit set. */
export function markNumeric(question: Extract<Question, { kind: 'numeric' }>, text: string): Verdict {
  const value = parseNumber(text);
  if (value === null) return { correct: false, expected: String(question.answer) };
  return markAnswer(question, { kind: 'numeric', value });
}
