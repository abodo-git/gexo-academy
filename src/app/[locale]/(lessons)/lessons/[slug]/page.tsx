import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { cache } from 'react';
import { type BlockLabels, BlockList } from '@/components/lesson/blocks';
import { ChallengeView } from '@/components/lesson/challenge-view';
import { QuestionBank } from '@/components/lesson/question-bank';
import { StageRail } from '@/components/lesson/stage-rail';
import { Link } from '@/i18n/navigation';
import { env } from '@/lib/env';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { listQuestions } from '@/modules/assessment/bank';
import { imageAssetIds } from '@/modules/assets/page-keys';
import { POSTER_TTL_SECONDS, signedAssetUrl } from '@/modules/assets/signed-url';
import { assetExists, existingKeys } from '@/modules/assets/store';
import { getLessonForReading, lessonsSharingSkills, nextLessonAfter } from '@/modules/catalog/service';
import { listQuestions as listLearnerQuestions } from '@/modules/community/questions';
import { listRatings, myRating, ratingSummary } from '@/modules/community/ratings';
import { getProgress } from '@/modules/lessons/progress';
import { getMissingCriteria, getProof } from '@/modules/lessons/proofs';
import { siteOrigin } from '@/modules/seo/sitemap';
import {
  breadcrumbJsonLd,
  courseJsonLd,
  lessonAlternates,
  lessonIsIndexable,
  lessonJsonLd,
} from '@/modules/seo/structured-data';
import { posterKey } from '@/modules/seo/summary-poster';
import { markStepAction, submitProofAction } from './actions';

/** A read-only lesson: what a learner reads, rendered from the stored version.
 *  Nothing here edits or grades; the page shows what the catalogue holds, and
 *  refuses to show what the policy would refuse. */
/**
 * One lookup per request, shared by the metadata and the page, so the refusal is
 * decided once and the title never comes from a lesson the page did not render.
 */
const loadLesson = cache(async (slug: string) => {
  const actor = await getActor();
  return { actor, lesson: await getLessonForReading(actor, slug) };
});

export async function generateMetadata({
  params,
}: {
  readonly params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const { lesson } = await loadLesson(slug);
  if (!lesson) notFound();
  // A canonical url and the other language, so one lesson is one page in two languages rather than two pages.
  const origin = siteOrigin(env.SITE_URL, env.BETTER_AUTH_URL);
  const alternates = lessonAlternates(origin, locale, lesson.slug);
  // The poster, when one has been rendered: a link preview with the lesson's own picture instead of a bare title.
  const poster = signedAssetUrl(posterKey(lesson.slug), POSTER_TTL_SECONDS);
  const hasPoster = await assetExists(posterKey(lesson.slug));
  return {
    title: lesson.title,
    description: lesson.summary,
    alternates: { canonical: alternates.canonical, languages: alternates.languages },
    // The paid rule, in the place a crawler looks first: a lesson a visitor who is not signed in cannot open is not
    // offered to a search engine. Its sitemap entry is gone for the same reason.
    robots: { index: lessonIsIndexable(lesson.access), follow: true },
    ...(hasPoster
      ? { openGraph: { title: lesson.title, description: lesson.summary, images: [{ url: poster }] } }
      : {}),
  };
}

export default async function LessonPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string; slug: string }>;
  readonly searchParams: Promise<{
    readonly proof?: string;
    readonly asked?: string;
    readonly answered?: string;
    readonly accepted?: string;
    readonly refused?: string;
    readonly rated?: string;
    readonly voted?: string;
    readonly moderated?: string;
  }>;
}) {
  const { locale, slug } = await params;
  const {
    proof: proofNotice,
    asked,
    answered,
    accepted: acceptedNotice,
    refused,
    rated,
    voted,
    moderated,
  } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'lesson' });
  const nav = await getTranslations({ locale, namespace: 'nav' });
  const { actor, lesson } = await loadLesson(slug);

  // No row, or a row this reader may not read: the same answer, so a draft's
  // existence is not revealed to someone who may not see it.
  if (!lesson) notFound();

  const labels: BlockLabels = {
    unknownBlock: t('unknownBlock'),
    malformedBlock: t('malformedBlock'),
    embedRefused: t('embedRefused'),
    imageMissing: t('imageMissing'),
    compareLabel: t('compareLabel'),
    compareMissing: t('compareMissing'),
    hotspotMissing: t('hotspotMissing'),
    hotspotSpots: t('hotspotSpots'),
    videoMissing: t('videoMissing'),
    quizCheck: t('quizCheck'),
    quizRight: t('quizRight'),
    quizWrong: t('quizWrong'),
    quizChooseFirst: t('quizChooseFirst'),
  };

  const bank = await listQuestions(actor, lesson.slug);
  const { content } = lesson;
  // One query for the whole page: which of the image keys these blocks name have bytes. A
  // renderer cannot await, so the answer travels down as a set.
  const assets = await existingKeys(
    imageAssetIds([
      content.read.blocks,
      [content.read.nowAction],
      ...content.do.steps.map((step) => step.blocks),
      ...content.do.steps.flatMap((step) => (step.hint ? [step.hint] : [])),
    ]),
  );
  const needsFileInput = ['file', 'screenshot', 'recording'].includes(content.prove.kind);
  const acceptTypes = content.prove.accept?.types ?? [];
  const acceptAttribute = acceptTypes
    .map((entry) => (entry.includes('/') ? entry : `.${entry.replace(/^\./, '')}`))
    .join(',');

  const next = await nextLessonAfter(actor, lesson.slug);
  // What a reviewer marked as missing, and where it can be fixed. Read only when the
  // proof was sent back: a list of refusals under an accepted proof would be a ghost.
  const askedOnLesson = await listLearnerQuestions(lesson.id, actor);
  // Moderation is offered to the people the roles matrix already trusts with admin:access - the same people
  // who review proofs - and the module refuses it again, so a hidden button is a courtesy, not the rule.
  const mayModerate = can(actor, 'admin:access');
  const ratings = await listRatings(lesson.id);
  const rating = ratingSummary(ratings);
  const myRatingRow = actor ? await myRating(lesson.id, actor.id) : null;
  // The steps by id and number, not by title: the page must not repeat the lesson's own text in a form,
  // both because a reader who cannot see it gets the same sentence twice from a screen reader and because
  // a locator that finds a step title once should keep finding it once (lesson.spec learned that the hard
  // way: a select of titles made getByText ambiguous and CI went red).
  const steps = content.do.steps.map((step, index) => ({ id: step.id ?? '', number: index + 1 }));
  // The route answers with a fixed set of reasons; the page names each one instead of trusting a
  // translation key to exist for whatever string arrived.
  const refusedText = refused
    ? ((
        {
          'body-short': t('refused_body-short'),
          'body-long': t('refused_body-long'),
          'question-missing': t('refused_question-missing'),
          'answer-missing': t('refused_answer-missing'),
          'not-your-question': t('refused_not-your-question'),
          'not-signed-in': t('refused_not-signed-in'),
          'own-answer': t('refused_own-answer'),
          'bad-value': t('refused_bad-value'),
          'not-allowed': t('refused_not-allowed'),
          'own-row': t('refused_own-row'),
          missing: t('refused_missing'),
        } as Record<string, string | undefined>
      )[refused] ?? refused)
    : null;
  const proofNow = await getProof(actor, lesson.id);
  const missing = proofNow?.status === 'redo' ? await getMissingCriteria(actor, lesson.id) : [];
  const fixes = missing.length > 0 ? await lessonsSharingSkills(actor, lesson.id) : [];
  const progress = await getProgress(actor, lesson.id);
  const submitted = await getProof(actor, lesson.id);

  // The breadcrumb is a path, not a list: the chapter's position number belongs where
  // chapters are enumerated, and a leading «0» in a path reads as a typo. When the
  // chapter carries the track's own name - the intro chapter does - one crumb is
  // enough, because a path that repeats itself is noise.
  const withoutNumber = (title: string): string =>
    title.replace(/^[0-9\u0660-\u0669]+(?:\.[0-9\u0660-\u0669]+)?\s+/, '').trim();
  const chapterCrumb = withoutNumber(lesson.chapterTitle);
  const trail =
    chapterCrumb && chapterCrumb !== lesson.trackTitle
      ? [lesson.trackTitle, chapterCrumb]
      : [lesson.trackTitle];

  // What a search engine may print, said once in the page rather than guessed from the text: the lesson itself, the
  // track it is part of, and where the page sits. One data block holding three nodes, because a crawler reads them
  // as one description of one page.
  const origin = siteOrigin(env.SITE_URL, env.BETTER_AUTH_URL);
  const structuredData = [
    lessonJsonLd({
      slug: lesson.slug,
      title: lesson.title,
      summary: lesson.summary,
      access: lesson.access,
      locale,
      origin,
    }),
    courseJsonLd({
      origin,
      locale,
      trackTitle: lesson.trackTitle,
      lesson: { slug: lesson.slug, title: lesson.title, summary: lesson.summary, access: lesson.access },
    }),
    breadcrumbJsonLd({
      origin,
      locale,
      lessonTitle: lesson.title,
      slug: lesson.slug,
      homeLabel: nav('home'),
      lessonsLabel: nav('map'),
    }),
  ];

  // A challenge is a row in `lessons`, so the proof, the queue and the reviewer's screen
  // are the same ones; only how the page reads is different.
  if (content.kind === 'challenge') {
    return (
      <>
        <script
          type="application/ld+json"
          data-testid="lesson-structured-data"
          // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD is data, escaped by JSON.stringify
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        <ChallengeView
          slug={lesson.slug}
          lesson={content}
          locale={locale}
          status={proofNow?.status ?? null}
          feedback={proofNow?.feedback ?? null}
          missing={missing}
          labels={labels}
          next={next}
          action={submitProofAction}
          assets={assets}
        />
      </>
    );
  }

  return (
    <article className="flex flex-col gap-8">
      <script
        type="application/ld+json"
        data-testid="lesson-structured-data"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD is data, escaped by JSON.stringify
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <header className="border-b border-[var(--line)] pb-6">
        <p className="m-0 text-[length:var(--fs-xs)] font-semibold text-[var(--ink-faint)]">
          {trail.join(' / ')}
        </p>
        <h1 className="mt-2 mb-0 text-[length:var(--fs-h1)]">{lesson.title}</h1>
        <p className="mt-3 mb-0 max-w-[52ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {lesson.summary}
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {lesson.sample ? (
            <span className="rounded-[var(--radius-sm)] border border-dashed border-[var(--warn-ink)] px-2 py-1 text-[length:var(--fs-xs)] text-[var(--warn-ink)]">
              {t('sampleBadge')}
            </span>
          ) : null}
          {progress.state === 'completed' ? (
            <span className="rounded-[var(--radius-sm)] bg-[var(--ok)] px-2 py-1 text-[length:var(--fs-xs)] font-semibold text-[var(--surface)]">
              {t('completedBadge')}
            </span>
          ) : null}
          {lesson.published ? null : (
            <span className="rounded-[var(--radius-sm)] border border-dashed border-[var(--line-strong)] px-2 py-1 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
              {t('draftBadge')}
            </span>
          )}
        </div>
      </header>

      <StageRail
        labels={{
          railLabel: t('railLabel'),
          sectionRead: t('sectionRead'),
          sectionDo: t('sectionDo'),
          sectionProve: t('sectionProve'),
          sectionCheck: t('sectionCheck'),
        }}
      />

      <section aria-labelledby="read">
        <h2 id="read" className="mb-3 text-[length:var(--fs-h2)]">
          {t('sectionRead')}
        </h2>
        <BlockList blocks={content.read.blocks} labels={labels} slug={lesson.slug} assets={assets} />
        <BlockList blocks={[content.read.nowAction]} labels={labels} slug={lesson.slug} assets={assets} />
      </section>

      <QuestionBank
        questions={bank}
        labels={{
          title: t('bankTitle'),
          check: t('quizCheck'),
          right: t('quizRight'),
          wrong: t('quizWrong'),
          chooseFirst: t('quizChooseFirst'),
          shortPlaceholder: t('bankShortPlaceholder'),
          attempts: t('bankAttempts'),
        }}
      />

      <section aria-labelledby="do">
        <h2 id="do" className="mb-3 text-[length:var(--fs-h2)]">
          {t('sectionDo')}
        </h2>
        <ol className="m-0 flex list-none flex-col gap-4 p-0">
          {content.do.steps.map((step, index) => {
            const done = step.id ? progress.stepsDone.includes(step.id) : false;
            return (
              <li
                key={step.id ?? index}
                className="rounded-[var(--radius)] border bg-[var(--surface)] p-4"
                style={{
                  borderColor: 'var(--line)',
                  borderInlineStartColor: done ? 'var(--ok)' : 'var(--line)',
                  borderInlineStartWidth: done ? '4px' : '1px',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 flex items-center gap-2 text-[length:var(--fs-h3)] font-bold text-[var(--ink)]">
                    <span aria-hidden="true" style={{ color: done ? 'var(--ok)' : 'var(--ink-faint)' }}>
                      {done ? '✓' : '○'}
                    </span>
                    <span className={done ? 'text-[var(--ink-muted)]' : undefined}>
                      {index + 1}. {step.title}
                    </span>
                  </p>
                  {step.id && actor ? (
                    <form action={markStepAction} className="m-0">
                      <input type="hidden" name="slug" value={lesson.slug} />
                      <input type="hidden" name="stepId" value={step.id} />
                      <input type="hidden" name="done" value={done ? 'false' : 'true'} />
                      <button
                        type="submit"
                        aria-pressed={done}
                        className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-3 py-1 text-[length:var(--fs-xs)] text-[var(--ink)]"
                      >
                        {done ? t('stepUndone') : t('stepDone')}
                      </button>
                    </form>
                  ) : null}
                </div>
                <BlockList blocks={step.blocks} labels={labels} assets={assets} />
                {step.hint ? <BlockList blocks={step.hint} labels={labels} assets={assets} /> : null}
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="prove">
        <h2 id="prove" className="mb-3 text-[length:var(--fs-h2)]">
          {t('sectionProve')}
        </h2>
        <div className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-faint)]">
            {t('proofKind')}: {t(`kind_${content.prove.kind}`)} — {t(`review_${content.prove.review}`)}
          </p>
          <p className="mt-2 mb-0 text-[var(--ink)]">{content.prove.prompt}</p>
          {submitted ? (
            <p className="mt-2 mb-0 text-[length:var(--fs-sm)] font-semibold text-[var(--ink)]">
              {t('proofStatus')}: {t(`status_${submitted.status}`)}
              {submitted.feedback ? (
                <span className="ms-2 font-normal text-[var(--ink-muted)]">«{submitted.feedback}»</span>
              ) : null}
            </p>
          ) : null}
          {proofNotice ? (
            <p
              role="status"
              className="mt-2 mb-0 rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-3 py-2 text-[length:var(--fs-sm)] text-[var(--ink)]"
            >
              {t(`notice_${proofNotice}`)}
            </p>
          ) : null}
          <ul className="mt-3 mb-0 flex list-none flex-col gap-2 p-0">
            {content.prove.checklist.map((item, index) => (
              <li
                key={index}
                className="flex items-start gap-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]"
              >
                <input type="checkbox" disabled aria-label={item} className="mt-1" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          {/* A new proof replaces the old one and sends the lesson back to the queue.
              That is the right offer after a redo and a real cost after an accept, so the
              learner is told which one they are looking at rather than finding the form
              gone or the decision silently undone. */}
          {actor && submitted && (submitted.status === 'accepted' || submitted.status === 'auto_ok') ? (
            <p className="mt-4 mb-0 rounded-[var(--radius-sm)] border border-dashed border-[var(--line-strong)] p-3 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
              {t('proofReplaces')}
            </p>
          ) : null}
          {missing.length > 0 ? (
            <div
              data-testid="missing-criteria"
              className="mt-4 rounded-[var(--radius-sm)] border border-[var(--warn-ink)] p-3"
            >
              <p className="m-0 font-semibold text-[var(--warn-ink)]">{t('missingTitle')}</p>
              <ul className="mt-2 mb-0 flex list-disc flex-col gap-1 ps-6 text-[var(--ink)]">
                {missing.map((criterion) => (
                  <li key={criterion}>{criterion}</li>
                ))}
              </ul>
              {fixes.length > 0 ? (
                <>
                  <p className="mt-3 mb-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                    {t('missingFixes')}
                  </p>
                  <ul className="m-0 flex list-none flex-col gap-1 p-0">
                    {fixes.map((fix) => (
                      <li key={fix.slug}>
                        <Link
                          href={`/lessons/${fix.slug}`}
                          className="text-[var(--accent)] underline-offset-4 hover:underline"
                        >
                          {fix.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="mt-3 mb-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
                  {t('missingNoFix')}
                </p>
              )}
            </div>
          ) : null}

          {actor ? (
            <form action={submitProofAction} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="slug" value={lesson.slug} />
              <input type="hidden" name="locale" value={locale} />
              {needsFileInput ? (
                <label className="flex flex-col gap-1 text-[length:var(--fs-sm)] text-[var(--ink)]">
                  {t('proofFile')}
                  <input type="file" name="file" required accept={acceptAttribute} />
                </label>
              ) : null}
              <label className="flex flex-col gap-1 text-[length:var(--fs-sm)] text-[var(--ink)]">
                {t('proofNote')}
                <textarea
                  name="note"
                  rows={3}
                  required={!needsFileInput}
                  className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--ground)] p-2 text-[var(--ink)]"
                />
              </label>
              <button
                type="submit"
                className="self-start rounded-[var(--radius-sm)] border border-[var(--accent)] px-4 py-2 text-[length:var(--fs-sm)] font-semibold text-[var(--accent)]"
              >
                {t('proofSubmit')}
              </button>
            </form>
          ) : null}
        </div>
      </section>

      {next ? (
        <nav aria-label={t('nextLabel')} className="border-t border-[var(--line)] pt-6">
          <Link
            href={`/lessons/${next.slug}`}
            className="flex flex-col gap-1 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4 no-underline"
          >
            <span className="text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{t('nextLabel')}</span>
            <span className="text-[length:var(--fs-h3)] font-bold text-[var(--accent)]">{next.title}</span>
          </Link>
        </nav>
      ) : null}

      <section aria-labelledby="check">
        <h2 id="check" className="mb-3 text-[length:var(--fs-h2)]">
          {t('sectionCheck')}
        </h2>
        <ul className="m-0 flex list-disc flex-col gap-2 ps-6 text-[var(--ink)]">
          {content.check.criteria.map((criterion, index) => (
            <li key={index}>{criterion}</li>
          ))}
        </ul>
      </section>

      {/* Phase 6's Q&A, read side: asking, answering and accepting. Votes, moderation and
          notifications are later units and hang off the same rows. */}
      <section id="questions" aria-labelledby="questions-title" className="flex flex-col gap-4">
        <h2 id="questions-title" className="m-0 text-[length:var(--fs-h2)]">
          {t('questionsTitle')}
        </h2>
        <p className="m-0 text-[var(--ink-muted)]">{t('questionsLead')}</p>

        {asked ? (
          <p role="status" data-testid="question-asked" className="m-0">
            {t('asked')}
          </p>
        ) : null}
        {answered ? (
          <p role="status" data-testid="answer-sent" className="m-0">
            {t('answered')}
          </p>
        ) : null}
        {moderated ? (
          <p role="status" data-testid="moderated" className="m-0">
            {t(`moderated_${moderated}`)}
          </p>
        ) : null}
        {voted ? (
          <p role="status" data-testid="vote-saved" className="m-0">
            {t('voted')}
          </p>
        ) : null}
        {acceptedNotice ? (
          <p role="status" data-testid="answer-accepted" className="m-0">
            {t('acceptedNotice')}
          </p>
        ) : null}
        {refusedText ? (
          <p role="alert" className="m-0 text-[var(--warn-ink)]">
            {refusedText}
          </p>
        ) : null}

        {askedOnLesson.length === 0 ? (
          <p className="m-0 text-[var(--ink-muted)]">{t('noQuestions')}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {askedOnLesson.map((question) => (
              <li
                key={question.id}
                data-testid="question"
                className="rounded-[var(--radius)] border border-[var(--line)] p-4"
              >
                <p className="m-0 font-semibold">{question.body}</p>
                {question.accepted ? (
                  <p className="m-0 mt-1 text-[length:var(--fs-xs)] text-[var(--accent)]">{t('accepted')}</p>
                ) : null}
                {question.answers.length > 0 ? (
                  <ul className="mt-2 mb-0 flex list-none flex-col gap-2 p-0 ps-4">
                    {question.answers.map((answer) => (
                      <li
                        key={answer.id}
                        data-testid="answer"
                        className={`border-s-2 ps-3 ${answer.accepted ? 'border-[var(--accent)]' : 'border-[var(--line)]'}`}
                      >
                        <span className="text-[length:var(--fs-sm)]">{answer.body}</span>
                        {/* One score per answer, and no button on your own: the module refuses it too, but
                            a button that can only fail is a button that wastes a person's press. */}
                        <span
                          className="ms-2 text-[length:var(--fs-xs)] text-[var(--ink-muted)]"
                          data-testid="answer-score"
                        >
                          {t('score')}: {answer.score}
                        </span>
                        {actor && !answer.answeredByMe ? (
                          <>
                            <form action="/api/community/votes" method="post" className="inline">
                              <input type="hidden" name="slug" value={lesson.slug} />
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="answerId" value={answer.id} />
                              <input type="hidden" name="value" value="1" />
                              <button
                                type="submit"
                                aria-label={t('voteUp')}
                                aria-pressed={answer.myVote === 1}
                                className={`ms-2 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[length:var(--fs-xs)] ${answer.myVote === 1 ? 'border-[var(--accent)]' : 'border-[var(--line)]'}`}
                              >
                                ▲
                              </button>
                            </form>
                            <form action="/api/community/votes" method="post" className="inline">
                              <input type="hidden" name="slug" value={lesson.slug} />
                              <input type="hidden" name="locale" value={locale} />
                              <input type="hidden" name="answerId" value={answer.id} />
                              <input type="hidden" name="value" value="-1" />
                              <button
                                type="submit"
                                aria-label={t('voteDown')}
                                aria-pressed={answer.myVote === -1}
                                className={`ms-1 rounded-[var(--radius-sm)] border px-2 py-0.5 text-[length:var(--fs-xs)] ${answer.myVote === -1 ? 'border-[var(--warn-ink)]' : 'border-[var(--line)]'}`}
                              >
                                ▼
                              </button>
                            </form>
                          </>
                        ) : null}
                        {mayModerate && !answer.answeredByMe ? (
                          <form action="/api/community/moderate" method="post" className="mt-1">
                            <input type="hidden" name="slug" value={lesson.slug} />
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="rowId" value={answer.id} />
                            <input type="hidden" name="intent" value="hide" />
                            <button type="submit" className="text-[length:var(--fs-xs)] underline">
                              {t('hide')}
                            </button>
                          </form>
                        ) : null}
                        {question.askedByMe && !answer.accepted ? (
                          <form action="/api/community/questions" method="post" className="mt-1">
                            <input type="hidden" name="slug" value={lesson.slug} />
                            <input type="hidden" name="locale" value={locale} />
                            <input type="hidden" name="intent" value="accept" />
                            <input type="hidden" name="questionId" value={question.id} />
                            <input type="hidden" name="answerId" value={answer.id} />
                            <button type="submit" className="text-[length:var(--fs-xs)] underline">
                              {t('accept')}
                            </button>
                          </form>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {actor ? (
                  <form action="/api/community/questions" method="post" className="mt-2 flex flex-col gap-2">
                    <input type="hidden" name="slug" value={lesson.slug} />
                    <input type="hidden" name="locale" value={locale} />
                    <input type="hidden" name="intent" value="answer" />
                    <input type="hidden" name="questionId" value={question.id} />
                    <textarea
                      name="body"
                      required
                      minLength={10}
                      maxLength={600}
                      rows={2}
                      aria-label={t('answerLabel')}
                      className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
                    />
                    <button
                      type="submit"
                      className="self-start rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-1.5"
                    >
                      {t('answer')}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {actor ? (
          <form
            action="/api/community/questions"
            method="post"
            className="flex flex-col gap-2"
            data-testid="ask-form"
          >
            <input type="hidden" name="slug" value={lesson.slug} />
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="intent" value="ask" />
            <textarea
              name="body"
              required
              minLength={10}
              maxLength={600}
              rows={3}
              aria-label={t('askLabel')}
              className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
            />
            <button
              type="submit"
              className="self-start rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-1.5"
            >
              {t('ask')}
            </button>
          </form>
        ) : null}
      </section>

      {/* Phase 6's lesson rating: stars, whether it helped, and where people got stuck. The stars are
          withheld under MIN_VOTES - the acceptance rule is «لا نجوم عامة تحت الحد الأدنى للأصوات», and a
          number printed for two votes would be one person's mood wearing an average. */}
      <section
        id="rating"
        aria-labelledby="rating-title"
        className="flex flex-col gap-3"
        data-testid="rating"
      >
        <h2 id="rating-title" className="m-0 text-[length:var(--fs-h2)]">
          {t('ratingTitle')}
        </h2>
        <p className="m-0 text-[var(--ink-muted)]">{t('ratingLead')}</p>

        {rated ? (
          <p role="status" data-testid="rating-saved" className="m-0">
            {t('rated')}
          </p>
        ) : null}

        <p className="m-0 text-[length:var(--fs-sm)]" data-testid="rating-summary">
          {t('ratingCount')}: {rating.count}
          {rating.averageStars === null ? (
            <span className="ms-2 text-[var(--ink-muted)]">{t('ratingHidden')}</span>
          ) : (
            <>
              <span className="ms-2">
                {t('ratingAverage')}: {rating.averageStars}
              </span>
              <span className="ms-2">
                {t('ratingUseful')}: {rating.usefulPercent}%
              </span>
              {rating.stuckStepId ? (
                <span className="ms-2" data-testid="rating-stuck">
                  {t('ratingStuck')}: {t('stepLabel')}{' '}
                  {steps.find((step) => step.id === rating.stuckStepId)?.number ?? rating.stuckStepId}
                </span>
              ) : null}
            </>
          )}
        </p>

        {myRatingRow ? (
          <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
            {t('ratingMine')}: {myRatingRow.stars}/5
          </p>
        ) : null}

        {actor ? (
          <form
            action="/api/community/ratings"
            method="post"
            className="flex flex-wrap items-end gap-3"
            data-testid="rating-form"
          >
            <input type="hidden" name="slug" value={lesson.slug} />
            <input type="hidden" name="locale" value={locale} />
            <label className="flex flex-col gap-1 text-[length:var(--fs-sm)]">
              {t('starsLabel')}
              <select
                name="stars"
                defaultValue={myRatingRow?.stars ?? 5}
                className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[length:var(--fs-sm)]">
              <input type="checkbox" name="useful" defaultChecked={myRatingRow?.useful ?? true} />
              {t('usefulLabel')}
            </label>
            <label className="flex flex-col gap-1 text-[length:var(--fs-sm)]">
              {t('stuckLabel')}
              <select
                name="stuckStepId"
                defaultValue={myRatingRow?.stuckStepId ?? ''}
                className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
              >
                <option value="">{t('stuckNone')}</option>
                {steps.map((step) => (
                  <option key={step.id} value={step.id}>
                    {t('stepLabel')} {step.number}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-1.5"
            >
              {t('rate')}
            </button>
          </form>
        ) : null}
      </section>
    </article>
  );
}
