import { getTranslations } from 'next-intl/server';

export async function SiteFooter({ locale }: { readonly locale: string }) {
  const t = await getTranslations({ locale, namespace: 'footer' });
  return (
    <footer className="mt-16 border-t border-[var(--line)] bg-[var(--surface-alt)]">
      <div className="mx-auto w-full max-w-[var(--wrap)] px-5 py-8 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
        <p className="m-0">{t('note')}</p>
      </div>
    </footer>
  );
}
