import type { ReactNode } from 'react';

/** The four states every screen owes the reader: loading, empty, error, done.
 *  A screen with no empty state is an unfinished screen. */

export function Skeleton({ label, lines = 3 }: { readonly label: string; readonly lines?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="flex flex-col gap-2.5">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, index) => (
        <div
          key={index}
          className="h-4 animate-pulse rounded-[var(--radius-sm)] bg-[var(--surface-alt)]"
          style={{ inlineSize: index === lines - 1 ? '60%' : '100%' }}
        />
      ))}
    </div>
  );
}

export function EmptyState({ title, body }: { readonly title: string; readonly body: string }) {
  return (
    <div className="rounded-[var(--radius)] border border-dashed border-[var(--line-strong)] bg-[var(--surface)] px-5 py-8 text-center">
      <p className="m-0 text-[length:var(--fs-h3)] font-bold text-[var(--ink)]">{title}</p>
      <p className="mx-auto mt-2 mb-0 max-w-[42ch] text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
        {body}
      </p>
    </div>
  );
}

export function ErrorState({
  title,
  body,
  action,
}: {
  readonly title: string;
  readonly body: string;
  readonly action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="rounded-[var(--radius)] border border-[var(--bad)] bg-[var(--surface)] px-5 py-8 text-center"
    >
      <p className="m-0 text-[length:var(--fs-h3)] font-bold text-[var(--ink)]">{title}</p>
      <p className="mx-auto mt-2 mb-4 max-w-[42ch] text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
        {body}
      </p>
      {action}
    </div>
  );
}
