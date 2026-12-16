import { getTranslations } from 'next-intl/server';
import { signOutAction } from '@/app/[locale]/(auth)/actions';
import { Link } from '@/i18n/navigation';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';

/** The header reads the session on the server. The sign-in link and the sign-out
 *  button are the only difference a visitor sees, and hiding them grants nothing. */
export async function SiteHeader({ locale }: { readonly locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  const actor = await getActor();
  const other = locale === 'ar' ? 'en' : 'ar';

  return (
    <header className="border-b border-[var(--line)] bg-[var(--surface)]">
      <div className="mx-auto flex w-full max-w-[var(--wrap)] flex-wrap items-center justify-between gap-3 px-5 py-4">
        <Link href="/" className="text-[length:var(--fs-lg)] font-bold no-underline text-[var(--ink)]">
          Gexo Academy
        </Link>
        <nav aria-label={t('label')} className="flex flex-wrap items-center gap-4 text-[length:var(--fs-sm)]">
          <Link href="/" className="text-[var(--ink-muted)] no-underline hover:text-[var(--accent)]">
            {t('home')}
          </Link>
          <Link href="/lessons" className="text-[var(--ink-muted)] no-underline hover:text-[var(--accent)]">
            {t('map')}
          </Link>
          {actor ? (
            <Link href="/me" className="text-[var(--ink-muted)] no-underline hover:text-[var(--accent)]">
              {t('me')}
            </Link>
          ) : null}
          {/* The queue is a reviewer's page. Hiding the link is a courtesy; the page
              itself answers 404 to anyone else. */}
          {can(actor, 'proof:review') ? (
            <Link href="/review" className="text-[var(--ink-muted)] no-underline hover:text-[var(--accent)]">
              {t('review')}
            </Link>
          ) : null}
          {/* The design page is for whoever builds this app: no link in a production build. */}
          {process.env.NODE_ENV === 'production' ? null : (
            <Link href="/design" className="text-[var(--ink-muted)] no-underline hover:text-[var(--accent)]">
              {t('design')}
            </Link>
          )}
          <Link
            href="/"
            locale={other}
            className="text-[var(--ink-faint)] no-underline hover:text-[var(--accent)]"
          >
            {other === 'ar' ? 'العربية' : 'English'}
          </Link>
          {actor ? (
            <form action={signOutAction}>
              <button
                type="submit"
                className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-3 py-1.5 text-[var(--ink)] hover:bg-[var(--surface-alt)]"
              >
                {t('logout')}
              </button>
            </form>
          ) : (
            <Link
              href="/login"
              className="rounded-[var(--radius-sm)] bg-[var(--accent)] px-3 py-1.5 font-semibold text-[var(--accent-ink)] no-underline"
            >
              {t('login')}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
