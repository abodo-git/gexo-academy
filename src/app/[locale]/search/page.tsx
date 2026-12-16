import { headers } from 'next/headers';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { hit } from '@/lib/rate-limit';
import { getActor } from '@/lib/session';
import { MAX_RESULTS, searchCatalog } from '@/modules/catalog/search';

/** Sixty searches a minute, keyed by the person when there is one and by the address otherwise.
 *
 *  Typing a word, then another, then narrowing it is how a person searches; sixty in a minute is more than that and
 *  far less than a scraper walking the catalogue needs. The refusal is a sentence on the page rather than a 429, so
 *  the person sees why the box stopped answering. */
export const SEARCH_LIMIT = { limit: 60, windowMs: 60_000 } as const;

/** Search: a box, and the lessons this reader may open that hold what they typed. */
export default async function SearchPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ q?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { q } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'search' });
  const actor = await getActor();
  const address = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'local';
  const decision = hit(`search:${actor?.id ?? address}`, SEARCH_LIMIT.limit, SEARCH_LIMIT.windowMs);
  const query = (q ?? '').trim();
  const hits = query && decision.allowed ? await searchCatalog(actor, query) : [];

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-4">
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-2 mb-0 text-[length:var(--fs-lg)] text-[var(--ink-muted)]">{t('lead')}</p>
      </header>

      {!decision.allowed ? (
        <p role="status" data-testid="search-limited" className="m-0 text-[var(--danger)]">
          {t('limited', { seconds: decision.retryAfter })}
        </p>
      ) : null}

      <form action={`/${locale}/search`} method="get" className="flex flex-wrap items-end gap-2">
        <label className="flex flex-1 flex-col gap-1 text-[length:var(--fs-sm)]">
          {t('label')}
          <input
            type="search"
            name="q"
            defaultValue={query}
            data-testid="search-input"
            className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
          />
        </label>
        <button
          type="submit"
          className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2"
          data-testid="search-submit"
        >
          {t('submit')}
        </button>
      </form>

      {query === '' ? null : hits.length === 0 ? (
        <p className="m-0 text-[var(--ink-muted)]" data-testid="search-empty">
          {t('empty')}
        </p>
      ) : (
        <>
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]" data-testid="search-count">
            {t('count')}: {hits.length}
            {hits.length === MAX_RESULTS ? ` ${t('capped')}` : ''}
          </p>
          <ul className="m-0 flex list-none flex-col gap-3 p-0" data-testid="search-results">
            {hits.map((hit) => (
              <li key={hit.slug} className="rounded-[var(--radius)] border border-[var(--line)] p-4">
                <Link
                  href={`/${locale}/lessons/${hit.slug}`}
                  className="text-[length:var(--fs-h3)]"
                  data-testid="search-hit"
                >
                  {hit.title}
                </Link>
                <p className="m-0 mt-1 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                  {hit.trackTitle} · {hit.chapterTitle}
                </p>
                <p className="m-0 mt-2 text-[length:var(--fs-sm)]">{hit.snippet}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
