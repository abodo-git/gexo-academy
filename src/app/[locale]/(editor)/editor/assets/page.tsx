import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { signedAssetUrl } from '@/modules/assets/signed-url';
import { keysNamedByLessons, listAssets } from '@/modules/assets/store';

/** Where an image is uploaded, and the only place its key is chosen.
 *
 *  The key is what a lesson's image block names, so it is typed by a person and checked twice: here
 *  by `safeKey` through the upload route, and again when the bytes are stored. */
export default async function AssetsPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{
    readonly done?: string;
    readonly refused?: string;
    readonly key?: string;
    readonly lessons?: string;
  }>;
}) {
  const { locale } = await params;
  const { done, refused, key, lessons } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'assets' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'lesson:create')) notFound();

  // Two queries for the page: what is stored, and what the lessons name. A page that asked per row
  // would be a query per image.
  const stored = await listAssets();
  const named = await keysNamedByLessons();
  const storedKeys = new Set(stored.map((asset) => asset.key));
  const missing = named.filter((entry) => !storedKeys.has(entry.key));

  return (
    <section>
      <p className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
        <Link href="/editor" className="no-underline">
          {t('back')}
        </Link>
      </p>
      <h1 className="mt-2 text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
      <p className="mt-1 text-[var(--ink-muted)]">{t('lead')}</p>

      {done === 'stored' ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('stored', { key: key ?? '' })}
        </p>
      ) : null}
      {refused || (done && done !== 'stored') ? (
        <p
          role="alert"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('refused')}: {refused ?? done}
          {refused === 'named-by-lesson' && lessons ? ` — ${key}: ${lessons}` : null}
        </p>
      ) : null}
      {done === 'deleted' ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('deleted', { key: key ?? '' })}
        </p>
      ) : null}

      <form
        action="/api/editor/assets"
        method="post"
        encType="multipart/form-data"
        className="mt-6 flex flex-col gap-3"
        data-testid="asset-form"
      >
        <input type="hidden" name="locale" value={locale} />
        <label htmlFor="key" className="font-semibold">
          {t('keyLabel')}
        </label>
        <p className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('keyHint')}</p>
        <input
          id="key"
          name="key"
          required
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-2 font-mono"
        />
        <label htmlFor="file" className="font-semibold">
          {t('fileLabel')}
        </label>
        <input id="file" name="file" type="file" accept="image/png,image/jpeg,image/webp" required />
        <button
          type="submit"
          className="self-start rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-2 font-semibold"
        >
          {t('upload')}
        </button>
      </form>

      <section className="mt-10">
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('storedTitle')}</h2>
        <ul className="mt-3 flex list-none flex-col gap-2 p-0">
          {stored.map((asset) => (
            <li
              key={asset.key}
              data-testid="asset-row"
              className="flex items-center gap-3 rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
            >
              <img
                src={signedAssetUrl(asset.key)}
                alt=""
                className="h-10 w-14 rounded-[var(--radius-sm)] object-cover"
              />
              <span className="font-mono text-[length:var(--fs-sm)]">{asset.key}</span>
              <span className="text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                {asset.mime} · {Math.round(asset.byteSize / 1024)} KB
              </span>
              <form action="/api/editor/assets" method="post" className="m-0 ms-auto">
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="intent" value="delete" />
                <input type="hidden" name="key" value={asset.key} />
                <button
                  type="submit"
                  className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-3 py-1 text-[length:var(--fs-xs)]"
                >
                  {t('delete')}
                </button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      {missing.length > 0 ? (
        <section className="mt-10" data-testid="missing-assets">
          <h2 className="text-[length:var(--fs-h3)] font-bold">{t('missingTitle')}</h2>
          <p className="mt-1 text-[var(--ink-muted)]">{t('missingLead')}</p>
          <ul className="mt-3 flex list-none flex-col gap-1 p-0">
            {missing.map((entry) => (
              <li key={entry.key} className="text-[length:var(--fs-sm)]">
                <span className="font-mono">{entry.key}</span> — {t('noBytes')} ·{' '}
                {entry.lessons.map((lesson) => lesson.title).join(' · ')}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </section>
  );
}
