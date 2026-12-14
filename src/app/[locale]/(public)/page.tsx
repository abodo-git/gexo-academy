import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState } from '@/components/ui/states';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { listPublishedTracks } from '@/modules/catalog/service';
import { listResumeLessons } from '@/modules/lessons/progress';

export default async function HomePage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'home' });
  const actor = await getActor();
  const tracks = await listPublishedTracks(actor);
  const resume = await listResumeLessons(actor);

  const loop = [
    { key: 'loopRead', title: 'اقرأ' },
    { key: 'loopDo', title: 'نفّذ' },
    { key: 'loopProve', title: 'أثبت' },
    { key: 'loopCheck', title: 'تحقّق' },
  ] as const;

  return (
    <>
      <section className="border-b border-[var(--line)] pb-10">
        <p className="m-0 mb-3 text-[length:var(--fs-sm)] font-semibold text-[var(--accent)]">
          {t('eyebrow')}
        </p>
        <h1 className="max-w-[24ch] text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-4 mb-0 max-w-[46ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {t('lead')}
        </p>
      </section>

      <section className="py-10">
        <h2 className="mb-5">{t('loopTitle')}</h2>
        <ol className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
          {loop.map((step, index) => (
            <li
              key={step.key}
              className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
            >
              <span className="text-[length:var(--fs-xs)] font-bold text-[var(--accent)]">
                {new Intl.NumberFormat('ar-EG').format(index + 1)}
              </span>
              <p className="m-0 mt-1 text-[length:var(--fs-h3)] font-bold text-[var(--ink)]">{step.title}</p>
              <p className="m-0 mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t(step.key)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Only what the person left open. A visitor sees no block at all rather than an
          empty one: "continue" with nothing to continue is noise. */}
      {resume.length > 0 ? (
        <section className="pt-4">
          <h2 className="mb-3">{t('resumeTitle')}</h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {resume.map((lesson) => (
              <li key={lesson.slug}>
                <Link
                  href={`/lessons/${lesson.slug}`}
                  className="text-[var(--accent)] underline-offset-4 hover:underline"
                >
                  {lesson.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="pt-4">
        <h2 className="mb-5">{t('tracksTitle')}</h2>
        {tracks.length === 0 ? (
          <EmptyState title={t('tracksEmptyTitle')} body={t('tracksEmptyBody')} />
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2">
            {tracks.map((track) => (
              <li
                key={track.slug}
                className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
              >
                <Link href="/" className="font-bold no-underline">
                  {track.title}
                </Link>
                <p className="m-0 mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{track.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
