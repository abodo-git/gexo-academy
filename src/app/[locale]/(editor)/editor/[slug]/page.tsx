import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AssetPicker } from '@/components/editor/asset-picker';
import { SourceAnchor } from '@/components/editor/source-anchor';
import { Link } from '@/i18n/navigation';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { pickableKeys } from '@/modules/assets/picker';
import { signedAssetUrl } from '@/modules/assets/signed-url';
import { keysNamedByLessons, listAssets } from '@/modules/assets/store';
import { DRAFT_COOKIE } from '@/modules/content/draft-cookie';
import { getEditableLesson } from '@/modules/content/editor';
import { listRevisions } from '@/modules/content/revisions';
import { findStepLine } from '@/modules/content/step-anchor';
import { restoreRevisionAction, saveLessonAction } from './actions';

interface Refusal {
  readonly line: number;
  readonly code: string;
  readonly message: string;
}

/** One lesson, as the person writing it sees it: the markdown it was built from, the
 *  problems the same linter the importer uses found, and the publish switch if their role
 *  has one. The text a refused save submitted comes back from a one-minute cookie, so a
 *  lint error costs a correction, not the work. */
export default async function EditLessonPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string; slug: string }>;
  readonly searchParams: Promise<{
    readonly saved?: string;
    readonly refused?: string;
    readonly restored?: string;
    /** A step id, from the "where people got stuck" report: land on that step's line. */
    readonly step?: string;
  }>;
}) {
  const { locale, slug } = await params;
  const { saved, refused, restored, step } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'editor' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'lesson:create')) notFound();

  const lesson = await getEditableLesson(actor, slug);
  if (!lesson) notFound();

  const jar = await cookies();
  const held = jar.get(DRAFT_COOKIE)?.value;
  let kept: { source: string; issues: Refusal[] } | null = null;
  if (held) {
    try {
      kept = JSON.parse(held) as { source: string; issues: Refusal[] };
    } catch {
      kept = null;
    }
  }

  const source = kept?.source ?? lesson.source ?? '';
  const mayPublish = can(actor, 'lesson:publish');
  // What the author can pick instead of typing a key from memory: what is stored, and what this
  // lesson names with nothing behind it. Two queries for the page, not one per key.
  const storedKeys = (await listAssets()).map((asset) => asset.key);
  const picker = pickableKeys(storedKeys, await keysNamedByLessons()).map((entry) => ({
    ...entry,
    url: entry.stored ? signedAssetUrl(entry.key) : '',
  }));
  const pickerLabels = {
    title: t('pickerTitle'),
    use: t('pickerUse'),
    noBytes: t('pickerNoBytes'),
    empty: t('pickerEmpty'),
  };
  // The line the report was about, when the editor was opened from it. A step the source no longer has is not an
  // error: the report is older than the edit, and the page says so rather than pretending to land somewhere.
  const stepLine = step ? findStepLine(source, step) : null;
  const revisions = await listRevisions(actor, lesson.id);
  const when = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return (
    <section>
      <p className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
        <Link href="/editor" className="no-underline">
          {t('back')}
        </Link>
      </p>
      <h1 className="mt-2 text-[length:var(--fs-2xl)] font-bold">{lesson.title}</h1>
      {lesson.published ? (
        <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
          {t('publishedTitle')}: {lesson.title}
        </p>
      ) : null}
      <p className="mt-1 text-[var(--ink-muted)]">
        {t('stateLabel')}: {t(`state_${lesson.published ? 'published' : lesson.status}`)} ·{' '}
        {t('versions', { count: lesson.versions })}
      </p>

      {saved === '1' ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('savedVersion')}
        </p>
      ) : null}
      {restored === '1' ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('restoredNotice')}
        </p>
      ) : null}
      {saved === 'same' ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t('savedSame')}
        </p>
      ) : null}
      {refused && kept ? (
        <div
          role="alert"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          <p className="font-semibold">{t('lintTitle')}</p>
          <ul className="mt-1 list-disc ps-5 text-[length:var(--fs-sm)]">
            {kept.issues.map((issue) => (
              <li key={issue.code + issue.line + issue.message}>
                {issue.line > 0 ? `${t('line', { line: issue.line })} ` : ''}
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {step ? (
        <p
          role="status"
          data-testid="step-anchor"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3 text-[length:var(--fs-sm)]"
        >
          {stepLine === null ? t('stepGone') : t('stepHere', { line: stepLine })}
        </p>
      ) : null}

      {stepLine === null ? null : <SourceAnchor textareaId="source" source={source} line={stepLine} />}

      <form action={saveLessonAction} className="mt-6 flex flex-col gap-3">
        <input type="hidden" name="slug" value={lesson.slug} />
        <input type="hidden" name="locale" value={locale} />
        <label htmlFor="source" className="font-semibold">
          {t('sourceLabel')}
        </label>
        <p className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('sourceHint')}</p>
        <textarea
          id="source"
          name="source"
          defaultValue={source}
          rows={24}
          dir="rtl"
          spellCheck={false}
          className="w-full rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-3 font-mono text-[length:var(--fs-sm)]"
        />
        <AssetPicker keys={picker} labels={pickerLabels} />
        <label htmlFor="changeNote" className="font-semibold">
          {t('changeNote')}
        </label>
        <input
          id="changeNote"
          name="changeNote"
          maxLength={200}
          className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-2"
        />
        <button
          type="submit"
          className="self-start rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-2 font-semibold"
        >
          {t('save')}
        </button>
      </form>

      <section className="mt-8 border-t border-[var(--line)] pt-4">
        <h2 className="font-semibold">{t('revisionsTitle')}</h2>
        <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('revisionsHint')}</p>
        {revisions.length === 0 ? (
          <p className="mt-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('revisionsEmpty')}</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-2" data-testid="revision-list">
            {revisions.map((revision) => (
              <li
                key={revision.id}
                data-testid="revision-row"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
              >
                <span className="text-[length:var(--fs-sm)]">
                  {when.format(revision.savedAt)} · {revision.savedBy} · {revision.firstLine}
                </span>
                <form action={restoreRevisionAction}>
                  <input type="hidden" name="slug" value={lesson.slug} />
                  <input type="hidden" name="lessonId" value={lesson.id} />
                  <input type="hidden" name="locale" value={locale} />
                  <input type="hidden" name="revisionId" value={revision.id} />
                  <button
                    type="submit"
                    className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-3 py-1 text-[length:var(--fs-sm)] font-semibold"
                  >
                    {t('restore')}
                  </button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>

      {mayPublish && lesson.versions > 0 ? (
        <form action="/api/editor/publish" method="post" className="mt-4">
          <input type="hidden" name="id" value={lesson.id} />
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="intent" value={lesson.published ? 'unpublish' : 'publish'} />
          <button
            type="submit"
            className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-2 font-semibold"
          >
            {lesson.published ? t('unpublish') : t('publish')}
          </button>
        </form>
      ) : null}
    </section>
  );
}
