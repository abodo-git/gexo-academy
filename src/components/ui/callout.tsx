import type { ReactNode } from 'react';

export type CalloutTone = 'tip' | 'warning' | 'note';

const TONES: Record<CalloutTone, string> = {
  tip: 'border-[var(--accent-soft-ink)]/30 bg-[var(--accent-soft)] text-[var(--accent-soft-ink)]',
  warning: 'border-[var(--warn-line)] bg-[var(--warn-bg)] text-[var(--warn-ink)]',
  note: 'border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink-muted)]',
};

export function Callout({
  tone = 'note',
  children,
}: {
  readonly tone?: CalloutTone;
  readonly children: ReactNode;
}) {
  return (
    <div
      className={[
        'my-4 rounded-[var(--radius)] border px-4 py-3 text-[length:var(--fs-sm)]',
        TONES[tone],
      ].join(' ')}
    >
      {children}
    </div>
  );
}
