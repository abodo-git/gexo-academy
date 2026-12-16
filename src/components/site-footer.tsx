import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function SiteFooter({ locale }: { readonly locale: string }) {
  const t = await getTranslations({ locale, namespace: 'footer' });
  return (
    <footer className="mt-16 border-t border-[var(--line)] bg-[var(--surface-alt)]">
      <div className="mx-auto flex w-full max-w-[var(--wrap)] flex-wrap items-center justify-between gap-3 px-5 py-8 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
        <p className="m-0">{t('note')}</p>
        {/* The two pages that say what this place promises and what it keeps, reachable from every page: a policy
            nobody can find is a policy that does not exist. */}
        <nav aria-label={t('legalNav')} className="flex flex-wrap items-center gap-4">
          <Link href="/privacy" data-testid="footer-privacy" className="no-underline">
            {t('privacy')}
          </Link>
          <Link href="/terms" data-testid="footer-terms" className="no-underline">
            {t('terms')}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
