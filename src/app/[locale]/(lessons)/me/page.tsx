import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { EmptyState } from '@/components/ui/states';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { listCatalog } from '@/modules/catalog/service';
import { myCertificates } from '@/modules/certificates/service';
import { listNotifications } from '@/modules/community/notifications';
import { listResumeLessons } from '@/modules/lessons/progress';
import { listMyProofs } from '@/modules/lessons/proofs';

/** لوحتي: what I am in the middle of, where I am, and what I sent.
 *
 *  The same three facts already live on three screens - «أكمل ما بدأته» on the home page,
 *  the state on every catalogue row, the proof status inside a lesson. This page is where
 *  a person finds them together, which is what the phase asks for and what a learner
 *  actually needs before deciding what to do next.
 *
 *  A visitor gets 404 rather than an empty dashboard: there is nothing of theirs to show,
 *  and a page of empty boxes pretending otherwise is worse than an honest not-found. */
export default async function MyPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'me' });
  const lessonT = await getTranslations({ locale, namespace: 'lesson' });

  const actor = await getActor();
  if (!actor) notFound();

  const notifications = await listNotifications(actor.id);
  const [resume, catalog, proofs, certificates] = await Promise.all([
    listResumeLessons(actor, 5),
    listCatalog(actor),
    listMyProofs(actor),
    myCertificates(actor),
  ]);
  const lessons = catalog.flatMap((track) => track.chapters.flatMap((chapter) => chapter.lessons));
  const done = lessons.filter((lesson) => lesson.state === 'completed');
  // A person who has started anything is not a newcomer, and telling them they have not
  // started a lesson while the same page says they finished one is a lie in two lines.
  const everStarted = lessons.some((lesson) => lesson.state !== null) || proofs.length > 0;
  const number = new Intl.NumberFormat(locale === 'ar' ? 'ar-EG' : 'en-GB');
  const format = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium' });

  return (
    <div className="flex flex-col gap-10">
      <header className="border-b border-[var(--line)] pb-6">
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-3 mb-0 max-w-[52ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {t('lead')}
        </p>
      </header>

      {/* Phase 6's notification: the person whose answer was accepted hears about it here. */}
      <section aria-labelledby="notifications" data-testid="notifications">
        <h2 id="notifications" className="mb-3 text-[length:var(--fs-h2)]">
          {t('notificationsTitle')}
        </h2>
        {notifications.length === 0 ? (
          <p className="m-0 text-[var(--ink-muted)]">{t('notificationsEmpty')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {notifications.map((notification) => (
              <li
                key={notification.id}
                data-testid="notification"
                className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
              >
                {notification.kind === 'answer-accepted'
                  ? t('notificationAnswerAccepted')
                  : notification.kind}
                <span className="ms-2 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
                  {format.format(notification.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="resume">
        <h2 id="resume" className="mb-3 text-[length:var(--fs-h2)]">
          {t('resumeTitle')}
        </h2>
        {resume.length === 0 ? (
          <EmptyState
            title={everStarted ? t('resumeNoneOpen') : t('resumeEmpty')}
            body={everStarted ? t('resumeNoneOpenBody') : t('resumeEmptyBody')}
          />
        ) : (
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
        )}
      </section>

      <section aria-labelledby="progress">
        <h2 id="progress" className="mb-3 text-[length:var(--fs-h2)]">
          {t('progressTitle')}
        </h2>
        <p className="mt-0 mb-3 text-[var(--ink-muted)]">
          {t('progressCount', { done: number.format(done.length), total: number.format(lessons.length) })}
        </p>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {lessons.map((lesson) => (
            <li key={lesson.slug} className="flex flex-wrap items-center gap-2">
              <Link
                href={`/lessons/${lesson.slug}`}
                className="text-[var(--accent)] underline-offset-4 hover:underline"
              >
                {lesson.title}
              </Link>
              {lesson.state === 'completed' ? (
                <span className="rounded-[var(--radius-sm)] bg-[var(--ok)] px-2 py-0.5 text-[length:var(--fs-xs)] font-semibold text-[var(--surface)]">
                  {lessonT('completedBadge')}
                </span>
              ) : null}
              {lesson.state === 'in_progress' ? (
                <span className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-2 py-0.5 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                  {t('started')}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {/* A finished track, with the code that proves it: the same page a stranger opens. */}
      {certificates.length > 0 ? (
        <section aria-labelledby="certificates" data-testid="certificates">
          <h2 id="certificates" className="mb-3 text-[length:var(--fs-h2)]">
            {t('certificatesTitle')}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {certificates.map((certificate) => (
              <li
                key={certificate.code}
                data-testid="certificate-row"
                className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
              >
                <Link href={`/verify/${certificate.code}`} data-testid="certificate-link">
                  {certificate.trackTitle}
                </Link>
                <span className="ms-2 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
                  {certificate.serial} · {format.format(certificate.issuedAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="proofs">
        <h2 id="proofs" className="mb-3 text-[length:var(--fs-h2)]">
          {t('proofsTitle')}
        </h2>
        {proofs.length === 0 ? (
          <EmptyState title={t('proofsEmpty')} body={t('proofsEmptyBody')} />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {proofs.map((proof) => (
              <li
                key={proof.lessonSlug}
                className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
              >
                <Link href={`/lessons/${proof.lessonSlug}`} className="font-semibold no-underline">
                  {proof.lessonTitle}
                </Link>
                <p className="mt-1 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                  {lessonT('proofStatus')}: {lessonT(`status_${proof.status}`)} ·{' '}
                  {format.format(proof.updatedAt)}
                </p>
                {proof.missing.length > 0 ? (
                  <ul className="mt-2 mb-0 flex list-disc flex-col gap-1 ps-6 text-[var(--ink)]">
                    {proof.missing.map((criterion) => (
                      <li key={criterion}>{criterion}</li>
                    ))}
                  </ul>
                ) : null}
                {proof.feedback ? (
                  <p className="mt-2 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                    «{proof.feedback}»
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
