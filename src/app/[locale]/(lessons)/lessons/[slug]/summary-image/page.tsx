import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getActor } from '@/lib/session';
import { getLessonForReading } from '@/modules/catalog/service';
import { POSTER_SIZE, posterOf } from '@/modules/seo/summary-poster';

/** The summary poster, as a page: what Playwright screenshots at a fixed size.
 *
 *  It is a real page rather than an image drawn by a library for one reason: Arabic shaping. The browser shapes
 *  it, and the screenshot keeps what the browser drew. It asks the lesson page's own read question, so a draft
 *  has no poster and a paid lesson the reader cannot open has none either. */
export default async function SummaryImagePage({
  params,
}: {
  readonly params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  const actor = await getActor();
  const lesson = await getLessonForReading(actor, slug);
  if (!lesson) notFound();

  const t = await getTranslations({ locale, namespace: 'summaryImage' });
  const poster = posterOf({
    title: lesson.title,
    summary: lesson.summary,
    trackTitle: lesson.trackTitle,
    criteria: lesson.content.check.criteria,
    minutes: lesson.estMinutes,
  });

  return (
    <article
      data-testid="summary-poster"
      style={{ width: POSTER_SIZE.width, height: POSTER_SIZE.height }}
      className="flex flex-col justify-between bg-[var(--surface)] p-16"
    >
      <header className="flex flex-col gap-6">
        <p className="m-0 text-[length:var(--fs-lg)] font-semibold text-[var(--accent)]">{poster.eyebrow}</p>
        <h1 className="m-0 text-[64px] leading-[1.15] font-bold text-[var(--ink)]" data-testid="poster-title">
          {poster.title}
        </h1>
        <p className="m-0 text-[36px] leading-[1.5] text-[var(--ink-muted)]" data-testid="poster-summary">
          {poster.summary}
        </p>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="m-0 text-[28px] font-semibold text-[var(--ink-faint)]">{t('criteriaTitle')}</h2>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {poster.criteria.map((criterion) => (
            <li
              key={criterion}
              className="flex items-start gap-3 text-[30px] leading-[1.4] text-[var(--ink)]"
            >
              <span aria-hidden="true" className="text-[var(--accent)]">
                ✓
              </span>
              <span>{criterion}</span>
            </li>
          ))}
        </ul>
      </section>

      <footer className="flex items-end justify-between">
        <p className="m-0 text-[length:var(--fs-xl)] font-bold text-[var(--ink)]">{t('brand')}</p>
        <p className="m-0 text-[length:var(--fs-lg)] text-[var(--ink-faint)]">
          {t('minutes', { minutes: poster.minutes })}
        </p>
      </footer>
    </article>
  );
}
