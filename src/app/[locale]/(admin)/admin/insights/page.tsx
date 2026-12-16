import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import type { Actor } from '@/lib/policy';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { stuckReport } from '@/modules/community/ratings';

/** «أين تعثّر الناس»: the steps readers named, by lesson, for the people who can fix them.
 *
 *  Phase 6's acceptance line says this report "opens the editor at the step". It opens the lesson's editor
 *  and names the step: the editor is a source textarea with no step anchors yet, so a link cannot land on a
 *  line it does not know. That is recorded in docs/decisions.md rather than pretended. */
export default async function InsightsPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'insights' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'admin:access')) notFound();

  const report = await stuckReport();

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="m-0 text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{t('lead')}</p>
      </header>

      {report.length === 0 ? (
        <p className="m-0 text-[var(--ink-muted)]" data-testid="insights-empty">
          {t('empty')}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {report.map((row) => (
            <li
              key={`${row.lessonSlug}:${row.stepId}`}
              data-testid="stuck-row"
              className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
            >
              <span>{row.lessonTitle}</span>
              <span className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                {row.stepNumber === null ? row.stepId : `${t('step')} ${row.stepNumber}`}
              </span>
              <span className="text-[length:var(--fs-sm)]">
                {t('count')}: {row.count}
              </span>
              <Link
                href={`/editor/${row.lessonSlug}?step=${encodeURIComponent(row.stepId)}`}
                className="text-[length:var(--fs-sm)] no-underline"
              >
                {t('openEditor')}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
