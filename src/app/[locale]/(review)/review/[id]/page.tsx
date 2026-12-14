import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { getProofForReview } from '@/modules/lessons/proofs';
import { reviewProofAction } from './actions';

/** One proof, as a person reads it: what was sent, for which lesson, and the two
 *  answers a person can give. A redo needs a reason, which the action enforces. */
export default async function ProofReviewPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string; id: string }>;
  readonly searchParams: Promise<{ readonly result?: string }>;
}) {
  const { locale, id } = await params;
  const { result } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'review' });
  const lessonT = await getTranslations({ locale, namespace: 'lesson' });

  const actor = await getActor();
  const proof = await getProofForReview(actor, id);
  if (!proof || !can(actor, 'proof:review')) notFound();

  const format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const pending = proof.status === 'needs_review';
  const size = proof.fileBytes === null ? null : Math.max(1, Math.round(proof.fileBytes / 1024)) + ' KB';

  return (
    <section>
      <Link href="/review" className="text-[length:var(--fs-sm)] text-[var(--ink-muted)] no-underline">
        {t('back')}
      </Link>

      <h1 className="mt-3 text-[length:var(--fs-2xl)] font-bold">{proof.lessonTitle}</h1>
      <p className="mt-2 text-[var(--ink-muted)]">
        {t('learner')}: {proof.learner} · {lessonT('proofKind')}: {lessonT('kind_' + proof.kind)} ·{' '}
        {format.format(proof.submittedAt)}
      </p>

      {result === 'refused' ? (
        <p className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--surface-alt)] p-3">
          {t('result_refused')}
        </p>
      ) : null}

      <section className="mt-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-[length:var(--fs-lg)] font-semibold">{t('what')}</h2>
        {proof.note ? (
          <p className="mt-2 whitespace-pre-wrap text-[var(--ink)]">{proof.note}</p>
        ) : (
          <p className="mt-2 text-[var(--ink-muted)]">{t('noNote')}</p>
        )}
        {proof.fileName ? (
          <p className="mt-4">
            <a
              href={`/${locale}/review/${proof.id}/file`}
              className="text-[var(--accent)] underline"
              target="_blank"
              rel="noreferrer"
            >
              {t('download')}
            </a>
            {size ? (
              <span className="ms-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{size}</span>
            ) : null}
          </p>
        ) : null}
      </section>

      <p className="mt-6">
        {lessonT('proofStatus')}: <strong>{lessonT('status_' + proof.status)}</strong>
        {proof.feedback ? <span className="ms-2 text-[var(--ink-muted)]">«{proof.feedback}»</span> : null}
      </p>

      {pending ? (
        <form action={reviewProofAction} className="mt-8 flex flex-col gap-4">
          <input type="hidden" name="id" value={proof.id} />
          <input type="hidden" name="locale" value={locale} />
          <label htmlFor="feedback" className="font-semibold">
            {t('feedbackLabel')}
          </label>
          <textarea
            id="feedback"
            name="feedback"
            rows={4}
            maxLength={1000}
            className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--surface)] p-3"
          />
          <p className="text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('feedbackHint')}</p>

          {proof.checklist.length > 0 ? (
            <fieldset className="flex flex-col gap-2 rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
              <legend className="px-1 font-semibold">{t('criteriaTitle')}</legend>
              <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('criteriaHint')}</p>
              {proof.checklist.map((criterion) => (
                <label key={criterion} className="flex items-start gap-2 text-[var(--ink)]">
                  <input type="checkbox" name="missing" value={criterion} className="mt-1" />
                  <span>{criterion}</span>
                </label>
              ))}
            </fieldset>
          ) : null}
          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              name="decision"
              value="accept"
              className="rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 font-semibold text-[var(--accent-ink)]"
            >
              {t('accept')}
            </button>
            <button
              type="submit"
              name="decision"
              value="redo"
              className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-4 py-2 font-semibold text-[var(--ink)]"
            >
              {t('redo')}
            </button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
