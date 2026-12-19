import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { APP_VERSION } from '@/lib/version';

export async function SiteFooter({ locale }: { readonly locale: string }) {
  const t = await getTranslations({ locale, namespace: 'footer' });
  return (
    <footer className="mt-16 border-t border-[var(--line)] bg-[var(--surface-alt)]">
      <div className="mx-auto flex w-full max-w-[var(--wrap)] flex-wrap items-center justify-between gap-3 px-5 py-8 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
        <p className="m-0">
          {t('note')}
          {/* The release number, readable off any page: a version nobody can see is a version nobody can report. */}
          <span className="ms-2 text-[var(--ink-faint)]" data-testid="footer-version">
            {t('version', { version: APP_VERSION })}
          </span>
        </p>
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
