import type { ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: Variant;
  readonly children: ReactNode;
}

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-[var(--radius)] px-5 py-2.5 text-[length:var(--fs-sm)] font-semibold transition-colors duration-[var(--duration)] disabled:opacity-60 disabled:cursor-not-allowed';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-[var(--accent)] text-[var(--accent-ink)] hover:opacity-90',
  secondary:
    'border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)]',
  ghost: 'text-[var(--accent)] hover:bg-[var(--accent-soft)]',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={[BASE, VARIANTS[variant], className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </button>
  );
}
