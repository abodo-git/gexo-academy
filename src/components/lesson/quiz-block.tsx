'use client';

/**
 * One quiz, answered in the page and marked by the server.
 *
 * The options are all this component is given: no key, no explanation. Pressing «تحقّق» posts what
 * the learner chose and prints what comes back, so the answer is in the page only after the
 * submission - which is what the acceptance asks for, measured rather than promised.
 */
import { useState } from 'react';

export interface QuizBlockProps {
  readonly slug: string;
  readonly index: number;
  readonly question: string;
  readonly options: readonly string[];
  readonly labels: {
    readonly check: string;
    readonly right: string;
    readonly wrong: string;
    readonly chooseFirst: string;
  };
}

interface Verdict {
  readonly correct: boolean;
  readonly explanation?: string;
}

export function QuizBlock({ slug, index, question, options, labels }: QuizBlockProps) {
  const [chosen, setChosen] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [complaint, setComplaint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggle = (option: number): void => {
    setVerdict(null);
    setChosen((held) => (held.includes(option) ? held.filter((one) => one !== option) : [...held, option]));
  };

  const submit = async (): Promise<void> => {
    if (chosen.length === 0) {
      setComplaint(labels.chooseFirst);
      return;
    }
    setBusy(true);
    setComplaint(null);
    try {
      const response = await fetch('/api/lesson/quiz', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ slug, index, chosen }),
      });
      if (!response.ok) {
        setComplaint(labels.wrong);
        return;
      }
      const body = (await response.json()) as Verdict;
      setVerdict(body);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="my-4 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
      data-testid="quiz"
    >
      <fieldset className="m-0 border-0 p-0">
        <legend className="m-0 p-0 font-bold text-[var(--ink)]">{question}</legend>
        <ul className="my-2 flex list-none flex-col gap-1.5 p-0">
          {options.map((option, optionIndex) => (
            <li key={optionIndex} className="text-[length:var(--fs-sm)] text-[var(--ink)]">
              <label className="flex cursor-pointer items-start gap-2">
                <input
                  type="checkbox"
                  name="option"
                  value={optionIndex}
                  checked={chosen.includes(optionIndex)}
                  onChange={() => toggle(optionIndex)}
                  className="mt-1"
                />
                <span>{option}</span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <button
        type="submit"
        disabled={busy}
        className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-1 font-semibold"
      >
        {labels.check}
      </button>
      {complaint ? (
        <p role="alert" className="m-0 mt-2 text-[length:var(--fs-sm)]">
          {complaint}
        </p>
      ) : null}
      {verdict ? (
        <div role="status" className="mt-2 text-[length:var(--fs-sm)]" data-testid="quiz-verdict">
          <p className="m-0 font-semibold">{verdict.correct ? labels.right : labels.wrong}</p>
          {verdict.explanation ? (
            <p className="m-0 mt-1 text-[var(--ink-muted)]">{verdict.explanation}</p>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
