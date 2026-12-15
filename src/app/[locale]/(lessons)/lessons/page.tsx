import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState } from '@/components/ui/states';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { planBadges } from '@/modules/catalog/badges';
import { listCatalog } from '@/modules/catalog/service';
import { reviewsBySlug } from '@/modules/community/track-reviews';

/** The catalogue: every lesson this reader may open, grouped by chapter, with the
 *  two facts a person needs before choosing - is it published, and is it a sample. */
export default async function CatalogPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'catalog' });
  const actor = await getActor();
  const catalog = await listCatalog(actor);
  // Every track's reviews, read once: the map below renders what this already holds.
  const reviewsByTrack = new Map(
    await Promise.all(
      catalog.map(async (track) => [track.slug, await reviewsBySlug(track.slug, actor)] as const),
    ),
  );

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
            {(({ reviews, summary }) => (
              <section
                id={`track-${track.slug}`}
                aria-labelledby={`track-${track.slug}-reviews`}
                data-testid="track-reviews"
                className="flex flex-col gap-2"
              >
                <h3 id={`track-${track.slug}-reviews`} className="m-0 text-[length:var(--fs-h3)]">
                  {t('reviewsTitle')}
                </h3>
                <p className="m-0 text-[length:var(--fs-sm)]" data-testid="track-reviews-summary">
                  {t('reviewsCount')}: {summary.count}
                  {summary.averageStars === null ? (
                    <span className="ms-2 text-[var(--ink-muted)]">{t('reviewsHidden')}</span>
                  ) : (
                    <span className="ms-2">
                      {t('reviewsAverage')}: {summary.averageStars}
                    </span>
                  )}
                </p>
                {reviews.length > 0 ? (
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {reviews.map((review) => (
                      <li
                        key={review.id}
                        data-testid="track-review"
                        className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
                      >
                        <span className="text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                          {review.stars}/5
                        </span>
                        <p className="m-0 mt-1 text-[length:var(--fs-sm)]">{review.body}</p>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {actor ? (
                  <form
                    action="/api/community/track-reviews"
                    method="post"
                    className="flex flex-wrap items-end gap-2"
                    data-testid="track-review-form"
                  >
                    <input type="hidden" name="slug" value={track.slug} />
                    <input type="hidden" name="locale" value={locale} />
                    <label className="flex flex-col gap-1 text-[length:var(--fs-sm)]">
                      {t('reviewsStars')}
                      <select
                        name="stars"
                        defaultValue="5"
                        className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
                      >
                        {[5, 4, 3, 2, 1].map((value) => (
                          <option key={value} value={value}>
                            {value}
                          </option>
                        ))}
                      </select>
                    </label>
                    <textarea
                      name="body"
                      required
                      minLength={20}
                      maxLength={600}
                      rows={2}
                      aria-label={t('reviewsBody')}
                      className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
                    />
                    <button
                      type="submit"
                      className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-1.5"
                    >
                      {t('reviewsSend')}
                    </button>
                  </form>
                ) : null}
              </section>
            ))(reviewsByTrack.get(track.slug) ?? { reviews: [], summary: { count: 0, averageStars: null } })}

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
                          href={`/lessons/${lesson.slug}`}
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
