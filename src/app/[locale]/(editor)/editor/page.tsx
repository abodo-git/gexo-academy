import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { lastChangeNotes, listEditableLessons } from '@/modules/content/editor';

/** The content tree: every lesson, what state it is in, and the one switch that changes
 *  what a visitor sees. Refused as a 404 for anyone who may not write content, the same
 *  way the review queue is. */
export default async function EditorPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ readonly done?: string; readonly refused?: string }>;
}) {
  const { locale } = await params;
  const { done, refused } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'editor' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'lesson:create')) notFound();

  const rows = await listEditableLessons(actor);
  const notes = await lastChangeNotes(actor);
  const mayPublish = can(actor, 'lesson:publish');
  const format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' });

  return (
    <section>
      <h1 className="text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
      <p className="mt-2 max-w-[60ch] text-[var(--ink-muted)]">{t('lead')}</p>

      {done ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('done_' + done)}
        </p>
      ) : null}
      {refused ? (
        <p
          role="alert"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('refused_' + refused)}
        </p>
      ) : null}

      {!mayPublish ? <p className="mt-4 text-[var(--ink-muted)]">{t('publishNeedsAdmin')}</p> : null}

      <ul className="mt-8 flex list-none flex-col gap-3 p-0">
        {rows.map((lesson) => (
          <li
            key={lesson.id}
            data-testid="editor-row"
            data-lesson-id={lesson.id}
            className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-4"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link href={'/editor/' + lesson.slug} className="font-semibold text-[var(--ink)] no-underline">
                {lesson.versionTitle ?? lesson.title}
              </Link>
              <span
                data-testid="editor-state"
                className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--ink-muted)]"
              >
                {t('state_' + (lesson.published ? 'published' : lesson.status))}
              </span>
              {lesson.kind === 'challenge' ? (
                <span className="text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                  {t('kind_challenge')}
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
              {lesson.trackTitle} · {lesson.chapterTitle} · {t('versions', { count: lesson.versions })} ·{' '}
              {format.format(lesson.updatedAt)}
            </p>
            {lesson.published && lesson.versionTitle && lesson.versionTitle !== lesson.title ? (
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                {t('publishedTitle')}: {lesson.title}
              </p>
            ) : null}
            {notes.get(lesson.id) ? (
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                {t('lastChange')}: {notes.get(lesson.id)}
              </p>
            ) : null}

            {mayPublish && lesson.versions > 0 ? (
              <form action="/api/editor/publish" method="post" className="mt-3">
                <input type="hidden" name="id" value={lesson.id} />
                <input type="hidden" name="locale" value={locale} />
                <input type="hidden" name="intent" value={lesson.published ? 'unpublish' : 'publish'} />
                <button
                  type="submit"
                  className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-1.5 font-semibold"
                >
                  {lesson.published ? t('unpublish') : t('publish')}
                </button>
              </form>
            ) : null}
            {mayPublish && lesson.versions === 0 ? (
              <p className="mt-3 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('noVersion')}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
