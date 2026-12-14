import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { listPendingProofs } from '@/modules/lessons/proofs';

/** The proofs waiting for a person. Refused as a 404 rather than a 403: a route that
 *  only reviewers use does not need to confirm it exists for everyone else. */
export default async function ReviewQueuePage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'review' });
  const lessonT = await getTranslations({ locale, namespace: 'lesson' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'proof:review')) notFound();

  const pending = await listPendingProofs(actor);
  const format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <section>
      <h1 className="text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
      <p className="mt-2 max-w-[60ch] text-[var(--ink-muted)]">{t('lead')}</p>

      {pending.length === 0 ? (
        <div className="mt-8 rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface-alt)] p-6">
          <h2 className="text-[length:var(--fs-lg)] font-semibold">{t('empty')}</h2>
          <p className="mt-1 text-[var(--ink-muted)]">{t('emptyBody')}</p>
        </div>
      ) : (
        <ul className="mt-8 flex list-none flex-col gap-3 p-0">
          {pending.map((proof) => (
            <li
              key={proof.id}
              className="rounded-[var(--radius-md)] border border-[var(--line)] bg-[var(--surface)] p-4"
            >
              <Link href={`/review/${proof.id}`} className="font-semibold text-[var(--ink)] no-underline">
                {proof.lessonTitle}
              </Link>
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                {lessonT(`kind_${proof.kind}`)} · {format.format(proof.submittedAt)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
