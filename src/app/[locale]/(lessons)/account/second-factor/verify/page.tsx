import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getActor } from '@/lib/session';
import { backupCodesLeft } from '@/modules/auth/enrolment';

/** The second step of a sign-in, for an account that turned it on.
 *
 *  This is the only page an enrolled account's unproved session can do anything on, so it says what is being asked
 *  and why, and it takes either kind of code: the six digits from the app, or one of the backup codes for the day
 *  the phone is gone. */
export default async function VerifySecondFactorPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ refused?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { refused } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'secondFactor' });
  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);
  if (!actor.secondFactorPendingVerify) redirect(`/${locale}/account`);

  const left = await backupCodesLeft(actor.id);

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('verifyTitle')}</h1>
        <p className="m-0 max-w-[60ch] text-[var(--ink-muted)]" data-testid="second-factor-verify-lead">
          {t('verifyLead')}
        </p>
      </header>

      {refused ? (
        <p role="status" data-testid="second-factor-verify-refused" className="m-0 text-[var(--danger)]">
          {refused === 'code-used'
            ? t('codeUsed')
            : refused === 'too-many'
              ? t('tooMany')
              : refused === 'code-shape'
                ? t('codeShape')
                : t('codeWrong')}
        </p>
      ) : null}

      <form
        action="/api/account/second-factor/verify"
        method="post"
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="locale" value={locale} />
        <label className="flex flex-1 flex-col gap-1 text-[length:var(--fs-sm)]">
          {t('verifyCodeLabel')}
          <input
            type="text"
            name="code"
            autoComplete="one-time-code"
            data-testid="second-factor-verify-code"
            className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2 font-mono"
          />
        </label>
        <button
          type="submit"
          data-testid="second-factor-verify-submit"
          className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2"
        >
          {t('verifySubmit')}
        </button>
      </form>

      <p
        className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]"
        data-testid="second-factor-verify-codes-left"
      >
        {t('codesLeft', { count: left })}
      </p>
    </div>
  );
}
