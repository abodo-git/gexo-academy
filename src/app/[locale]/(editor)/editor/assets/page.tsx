import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';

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
  }>;
}) {
  const { locale } = await params;
  const { done, refused, key } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'assets' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'lesson:create')) notFound();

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
    </section>
  );
}
