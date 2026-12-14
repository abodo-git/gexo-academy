import type { InputHTMLAttributes } from 'react';

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  readonly label: string;
  readonly hint?: string;
  readonly error?: string;
  readonly id: string;
}

/** A labelled input. Hint and error are wired to the input by id, so a screen
 *  reader reads them with the field instead of after it. */
export function Field({ label, hint, error, id, className = '', ...rest }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[length:var(--fs-sm)] font-semibold text-[var(--ink)]">
        {label}
      </label>
      <input
        id={id}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        className={[
          'rounded-[var(--radius)] border bg-[var(--surface)] px-3.5 py-2.5 text-[length:var(--fs-base)] text-[var(--ink)]',
          error ? 'border-[var(--bad)]' : 'border-[var(--line-strong)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      />
      {hint ? (
        <p id={hintId} className="m-0 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="m-0 text-[length:var(--fs-xs)] font-semibold text-[var(--bad)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
