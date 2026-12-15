'use client';

/**
 * The question bank as a person meets it: one question at a time, marked by the server.
 *
 * The component is given `PublicQuestion` - a shape with no answer in it - and posts what was
 * chosen to `/api/lesson/questions`. The verdict and the explanation come back only after the
 * submission, which is the acceptance in `references/10` read literally.
 */
import { useState } from 'react';
import type { PublicQuestion } from '@/modules/assessment/bank';

export interface QuestionBankLabels {
  readonly title: string;
  readonly check: string;
  readonly right: string;
  readonly wrong: string;
  readonly chooseFirst: string;
  readonly shortPlaceholder: string;
  readonly attempts: string;
}

interface Verdict {
  readonly correct: boolean;
  readonly expected: string;
  readonly attempts: number;
}

function answerFor(question: PublicQuestion, chosen: number[], text: string): unknown | null {
  switch (question.kind) {
    case 'single':
      return chosen.length === 1 ? { kind: 'single', chosen: chosen[0] } : null;
    case 'multiple':
      return chosen.length > 0 ? { kind: 'multiple', chosen } : null;
    case 'short':
      return text.trim() === '' ? null : { kind: 'short', text };
    case 'numeric': {
      const value = Number(text.replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))));
      return Number.isFinite(value) ? { kind: 'numeric', value } : null;
    }
    case 'true-false':
      return chosen.length === 1 ? { kind: 'true-false', chosen: chosen[0] === 0 } : null;
    default:
      return null;
  }
}

export function QuestionBank({
  questions,
  labels,
}: {
  readonly questions: readonly PublicQuestion[];
  readonly labels: QuestionBankLabels;
}) {
  const [chosen, setChosen] = useState<Record<string, number[]>>({});
  const [text, setText] = useState<Record<string, string>>({});
  const [verdicts, setVerdicts] = useState<Record<string, Verdict>>({});
  const [complaint, setComplaint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (questions.length === 0) return null;

  const toggle = (id: string, option: number): void => {
    setVerdicts(({ [id]: _gone, ...rest }) => rest);
    setChosen((held) => {
      const mine = held[id] ?? [];
      return {
        ...held,
        [id]: mine.includes(option) ? mine.filter((one) => one !== option) : [...mine, option],
      };
    });
  };

  const submit = async (question: PublicQuestion): Promise<void> => {
    const answer = answerFor(question, chosen[question.id] ?? [], text[question.id] ?? '');
    if (!answer) {
      setComplaint(labels.chooseFirst);
      return;
    }
    setBusy(true);
    setComplaint(null);
    try {
      const response = await fetch('/api/lesson/questions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ questionId: question.id, answer }),
      });
      if (!response.ok) {
        setComplaint(labels.wrong);
        return;
      }
      const verdict = (await response.json()) as Verdict;
      setVerdicts((held) => ({ ...held, [question.id]: verdict }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="bank" className="mt-8" data-testid="question-bank">
      <h2 id="bank" className="mb-3 text-[length:var(--fs-h2)]">
        {labels.title}
      </h2>
      <ul className="m-0 flex list-none flex-col gap-4 p-0">
        {questions.map((question) => {
          const verdict = verdicts[question.id];
          return (
            <li
              key={question.id}
              data-testid="question"
              className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
            >
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit(question);
                }}
              >
                <fieldset className="m-0 border-0 p-0">
                  <legend className="m-0 p-0 font-bold text-[var(--ink)]">{question.prompt}</legend>
                  {question.options ? (
                    <ul className="my-2 flex list-none flex-col gap-1.5 p-0">
                      {question.options.map((option, index) => (
                        <li key={index} className="text-[length:var(--fs-sm)]">
                          <label className="flex cursor-pointer items-start gap-2">
                            <input
                              type={question.kind === 'multiple' ? 'checkbox' : 'radio'}
                              name={`q-${question.id}`}
                              checked={(chosen[question.id] ?? []).includes(index)}
                              onChange={() => toggle(question.id, index)}
                              className="mt-1"
                            />
                            <span>{option}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : question.kind === 'true-false' ? (
                    <ul className="my-2 flex list-none flex-col gap-1.5 p-0">
                      {[labels.right, labels.wrong].map((_option, index) => (
                        <li key={index} className="text-[length:var(--fs-sm)]">
                          <label className="flex cursor-pointer items-start gap-2">
                            <input
                              type="radio"
                              name={`q-${question.id}`}
                              checked={(chosen[question.id] ?? []).includes(index)}
                              onChange={() => toggle(question.id, index)}
                              className="mt-1"
                            />
                            <span>{index === 0 ? 'صحيح' : 'خطأ'}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <input
                      type="text"
                      value={text[question.id] ?? ''}
                      onChange={(event) =>
                        setText((held) => ({ ...held, [question.id]: event.target.value }))
                      }
                      placeholder={labels.shortPlaceholder}
                      className="my-2 w-full rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-2"
                      aria-label={question.prompt}
                    />
                  )}
                </fieldset>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-1 font-semibold"
                >
                  {labels.check}
                </button>
                {verdict ? (
                  <p
                    role="status"
                    data-testid="question-verdict"
                    className="m-0 mt-2 text-[length:var(--fs-sm)] font-semibold"
                  >
                    {verdict.correct ? labels.right : `${labels.wrong} ${verdict.expected}`}
                    {verdict.attempts > 0 ? (
                      <span className="ms-2 font-normal text-[var(--ink-muted)]">
                        {labels.attempts.replace('{count}', String(verdict.attempts))}
                      </span>
                    ) : null}
                  </p>
                ) : null}
              </form>
            </li>
          );
        })}
      </ul>
      {complaint ? (
        <p role="alert" className="mt-2 text-[length:var(--fs-sm)]">
          {complaint}
        </p>
      ) : null}
    </section>
  );
}
