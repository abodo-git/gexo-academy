import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState } from '@/components/ui/states';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { planBadges } from '@/modules/catalog/badges';
import { listCatalog } from '@/modules/catalog/service';

/** The catalogue: every lesson this reader may open, grouped by chapter, with the
 *  two facts a person needs before choosing - is it published, and is it a sample. */
export default async function CatalogPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'catalog' });
  const actor = await getActor();
  const catalog = await listCatalog(actor);

  return (
    <div className="flex flex-col gap-8">
      <header className="border-b border-[var(--line)] pb-6">
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-3 mb-0 max-w-[52ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {t('lead')}
        </p>
      </header>

      {catalog.length === 0 ? (
        <EmptyState title={t('emptyTitle')} body={t('emptyBody')} />
      ) : (
        catalog.map((track) => (
          <section key={track.slug} className="flex flex-col gap-4">
            <h2 className="m-0 text-[length:var(--fs-h2)]">{track.title}</h2>
            {track.chapters.map((chapter) => {
              const badges = planBadges(
                chapter.lessons.map((lesson) => ({
                  published: lesson.published,
                  state: lesson.state,
                  sample: lesson.sample,
                })),
              );
              return (
                <div
                  key={chapter.slug}
                  className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="m-0 text-[length:var(--fs-h3)] text-[var(--ink)]">{chapter.title}</h3>
                    {/* One line for the whole card, and only when it is true of every row:
                      a chapter that is all drafts today can mix tomorrow, so this is
                      computed from the lessons rather than assumed. */}
                    {badges.chapterAllDrafts ? (
                      <span className="rounded-[var(--radius-sm)] border border-dashed border-[var(--line-strong)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
                        {t('chapterDrafts')}
                      </span>
                    ) : null}
                  </div>
                  <ol className="mt-3 mb-0 flex list-none flex-col gap-2 p-0">
                    {chapter.lessons.map((lesson, index) => (
                      <li key={lesson.slug} className="flex flex-wrap items-center gap-2">
                        <Link
                          href={'/lessons/' + lesson.slug}
                          className="text-[var(--accent)] underline-offset-4 hover:underline"
                        >
                          {index + 1}. {lesson.title}
                        </Link>
                        {/* The reader's state leads: what they did outranks what we have not
                          published. */}
                        {badges.rows[index]?.state === 'completed' ? (
                          <span className="rounded-[var(--radius-sm)] bg-[var(--ok)] px-2 py-0.5 text-[length:var(--fs-xs)] font-semibold text-[var(--surface)]">
                            {t('finished')}
                          </span>
                        ) : null}
                        {badges.rows[index]?.state === 'in_progress' ? (
                          <span className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                            {t('started')}
                          </span>
                        ) : null}
                        {badges.rows[index]?.draft ? (
                          <span className="rounded-[var(--radius-sm)] border border-dashed border-[var(--line-strong)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
                            {t('draft')}
                          </span>
                        ) : null}
                        {badges.rows[index]?.sample ? (
                          <span className="rounded-[var(--radius-sm)] border border-dashed border-[var(--warn-ink)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--warn-ink)]">
                            {t('sample')}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                </div>
              );
            })}
          </section>
        ))
      )}
    </div>
  );
}
