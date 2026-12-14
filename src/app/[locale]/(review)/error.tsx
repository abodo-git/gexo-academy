'use client';

import { useTranslations } from 'next-intl';

/** The queue's own failure state, so a database hiccup shows a sentence rather than
 *  the framework's default page. */
export default function ReviewError({ reset }: { readonly error: Error; readonly reset: () => void }) {
  const t = useTranslations('states');
  return (
    <section>
      <h1 className="text-[length:var(--fs-2xl)] font-bold">{t('errorTitle')}</h1>
      <p className="mt-2 text-[var(--ink-muted)]">{t('errorBody')}</p>
      <button
        type="button"
        onClick={reset}
        className="mt-6 rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)]"
      >
        {t('retry')}
      </button>
    </section>
  );
}
