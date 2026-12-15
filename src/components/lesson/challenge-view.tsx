import { getTranslations } from 'next-intl/server';
import type { Lesson } from '@/content/lesson/schema';
import { Link } from '@/i18n/navigation';
import type { ProofStatus } from '@/modules/lessons/proof-rules';
import { type BlockLabels, BlockList } from './blocks';

/** The chapter's task: the brief, its criteria, one way to prove it, and the result.
 *
 *  Ref 04: "صفحة تُظهر المهمة، قائمة المعايير، مدخل الإثبات. زر واحد للتسليم. النتيجة:
 *  نجاح أو إعادة مع بطاقة تُسمّي الدروس التي يرجع إليها المتعلّم". A challenge is a row in
 *  `lessons` with kind='challenge', so the proof, the queue, the reviewer's screen and the
 *  missing-criteria column are the same ones a lesson uses - this file is only how the
 *  page reads.
 */
export async function ChallengeView({
  slug,
  lesson,
  locale,
  status,
  feedback,
  missing,
  labels,
  next,
  action,
  assets,
}: {
  readonly slug: string;
  readonly lesson: Lesson;
  readonly locale: string;
  readonly status: ProofStatus | null;
  readonly feedback: string | null;
  readonly missing: readonly string[];
  readonly labels: BlockLabels;
  readonly next: { readonly slug: string; readonly title: string } | null;
  readonly action: (formData: FormData) => Promise<void>;
  /** The image keys this page proved exist, asked once by the page. */
  readonly assets: ReadonlySet<string>;
}) {
  const t = await getTranslations({ locale, namespace: 'challenge' });
  const lessonT = await getTranslations({ locale, namespace: 'lesson' });

  const revisit = lesson.prove.revisit ?? [];
  const fixFor = (criterion: string): string | null =>
    revisit.find((entry) => entry.criterion === criterion)?.lessonSlug ?? null;

  const succeeded = status === 'accepted' || status === 'auto_ok';
  const needsWork = status === 'redo';
  const needsFile = ['file', 'screenshot', 'recording'].includes(lesson.prove.kind);
  const acceptTypes = lesson.prove.accept?.types ?? [];
  const acceptAttribute = acceptTypes
    .map((entry) => (entry.includes('/') ? entry : `.${entry.replace(/^\./, '')}`))
    .join(',');

  return (
    <article className="flex flex-col gap-8">
      <header className="border-b border-[var(--line)] pb-6">
        <p className="m-0 text-[length:var(--fs-xs)] font-semibold text-[var(--accent)]">{t('badge')}</p>
        <h1 className="mt-2 mb-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-3 mb-0 max-w-[52ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {t('lead')}
        </p>
      </header>

      <section aria-labelledby="brief">
        <h2 id="brief" className="mb-3 text-[length:var(--fs-h2)]">
          {t('brief')}
        </h2>
        <BlockList blocks={lesson.read.blocks} labels={labels} assets={assets} />
        <BlockList blocks={[lesson.read.nowAction]} labels={labels} assets={assets} />
      </section>

      <section aria-labelledby="criteria">
        <h2 id="criteria" className="mb-3 text-[length:var(--fs-h2)]">
          {t('criteria')}
        </h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lesson.prove.checklist.map((criterion) => {
            const fixSlug = fixFor(criterion);
            return (
              <li key={criterion} className="flex flex-wrap items-baseline gap-2 text-[var(--ink)]">
                <span>{criterion}</span>
                {fixSlug ? (
                  <Link
                    href={`/lessons/${fixSlug}`}
                    className="text-[length:var(--fs-sm)] text-[var(--accent)] underline-offset-4 hover:underline"
                  >
                    {t('criterionLesson')}
                  </Link>
                ) : (
                  <span className="text-[length:var(--fs-sm)] text-[var(--ink-faint)]">
                    {t('criterionNoLesson')}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="prove">
        <h2 id="prove" className="mb-3 text-[length:var(--fs-h2)]">
          {t('proof')}
        </h2>
        <div className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="m-0 text-[var(--ink)]">{lesson.prove.prompt}</p>
          {status ? (
            <p className="mt-2 mb-0 text-[length:var(--fs-sm)] font-semibold text-[var(--ink)]">
              {lessonT('proofStatus')}: {lessonT(`status_${status}`)}
            </p>
          ) : null}

          {succeeded ? (
            <div className="mt-4 rounded-[var(--radius-sm)] border border-[var(--ok)] p-3">
              <p className="m-0 font-semibold text-[var(--ok)]">{t('success')}</p>
              <p className="mt-1 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                {t('successBody')}
              </p>
            </div>
          ) : null}

          {needsWork ? (
            <div
              data-testid="challenge-redo"
              className="mt-4 rounded-[var(--radius-sm)] border border-[var(--warn-ink)] p-3"
            >
              <p className="m-0 font-semibold text-[var(--warn-ink)]">{t('redoTitle')}</p>
              <p className="mt-1 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('redoBody')}</p>
              <ul className="mt-2 mb-0 flex list-disc flex-col gap-1 ps-6 text-[var(--ink)]">
                {(missing.length > 0 ? missing : lesson.prove.checklist).map((criterion) => {
                  const fixSlug = fixFor(criterion);
                  return (
                    <li key={criterion}>
                      <span>{criterion}</span>
                      {fixSlug ? (
                        <Link
                          href={`/lessons/${fixSlug}`}
                          className="ms-2 text-[length:var(--fs-sm)] text-[var(--accent)] underline-offset-4 hover:underline"
                        >
                          {t('revisit')}
                        </Link>
                      ) : (
                        <span className="ms-2 text-[length:var(--fs-sm)] text-[var(--ink-faint)]">
                          {t('noRevisit')}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
              {feedback ? (
                <p className="mt-2 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">«{feedback}»</p>
              ) : null}
            </div>
          ) : null}

          {succeeded ? null : (
            <form action={action} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="locale" value={locale} />
              {needsFile ? (
                <label className="flex flex-col gap-1 text-[length:var(--fs-sm)] text-[var(--ink)]">
                  {lessonT('proofFile')}
                  <input type="file" name="file" required accept={acceptAttribute} />
                </label>
              ) : null}
              <label className="flex flex-col gap-1 text-[length:var(--fs-sm)] text-[var(--ink)]">
                {lessonT('proofNote')}
                <textarea
                  name="note"
                  rows={3}
                  required={!needsFile}
                  className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--ground)] p-2 text-[var(--ink)]"
                />
              </label>
              <button
                type="submit"
                className="self-start rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-[length:var(--fs-sm)] font-semibold text-[var(--accent-ink)]"
              >
                {t('submit')}
              </button>
            </form>
          )}

          {succeeded && next ? (
            <Link
              href={`/lessons/${next.slug}`}
              className="mt-4 inline-block text-[var(--accent)] underline-offset-4 hover:underline"
            >
              {lessonT('nextLabel')}: {next.title}
            </Link>
          ) : null}
        </div>
      </section>
    </article>
  );
}
