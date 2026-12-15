import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getActor } from '@/lib/session';
import { backupCodesLeft, secondFactorEnrolled } from '@/modules/auth/enrolment';

/** Enrolment: the one screen an account held at enrolment can reach, and the way out of the held state.
 *
 *  The uri is shown as text as well as a QR: a person whose authenticator is on another device can type it, and a
 *  screen that only offers a picture is a screen some people cannot use. The backup codes are shown once, because
 *  the database keeps only what the plugin needs and nothing here reads them back.
 */
export default async function EnrolSecondFactorPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ step?: string; refused?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { step, refused } = await searchParams;
  const t = await getTranslations({ locale, namespace: 'secondFactor' });
  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);

  const enrolled = await secondFactorEnrolled(actor.id);
  if (enrolled) {
    const left = await backupCodesLeft(actor.id);
    return (
      <div className="flex flex-col gap-4">
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="m-0" data-testid="second-factor-already">
          {t('already')}
        </p>
        {/* The count, because a person who does not know how many codes are left finds out at the worst moment. */}
        <p className="m-0 text-[var(--ink-muted)]" data-testid="second-factor-codes-left">
          {t('codesLeft', { count: left })}
        </p>
      </div>
    );
  }

  const setup =
    step === 'confirm' ? JSON.parse((await cookies()).get('two-factor-setup')?.value ?? 'null') : null;

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-2 mb-0 max-w-[60ch] text-[var(--ink-muted)]">{t('lead')}</p>
      </header>

      {refused ? (
        <p role="status" data-testid="second-factor-refused" className="m-0 text-[var(--danger)]">
          {refused === 'code-wrong'
            ? t('codeWrong')
            : refused === 'code-used'
              ? t('codeUsed')
              : refused === 'too-many'
                ? t('tooMany')
                : t('codeShape')}
        </p>
      ) : null}

      {setup ? (
        <>
          <section className="flex flex-col gap-2 rounded-[var(--radius)] border border-[var(--line)] p-4">
            <h2 className="m-0 text-[length:var(--fs-h3)]">{t('uriTitle')}</h2>
            <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('uriLead')}</p>
            <code
              className="m-0 break-all rounded-[var(--radius-sm)] bg-[var(--surface)] p-2 text-[length:var(--fs-xs)]"
              data-testid="second-factor-uri"
            >
              {setup.uri}
            </code>
            <h2 className="m-0 mt-4 text-[length:var(--fs-h3)]">{t('codesTitle')}</h2>
            <ul className="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="second-factor-codes">
              {(setup.codes as string[]).map((code) => (
                <li key={code} className="font-mono text-[length:var(--fs-sm)]">
                  {code}
                </li>
              ))}
            </ul>
          </section>

          <form
            action="/api/account/second-factor/confirm"
            method="post"
            className="flex flex-wrap items-end gap-2"
          >
            <input type="hidden" name="locale" value={locale} />
            <label className="flex flex-1 flex-col gap-1 text-[length:var(--fs-sm)]">
              {t('codeLabel')}
              <input
                type="text"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                data-testid="second-factor-code"
                className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2 font-mono"
              />
            </label>
            <button
              type="submit"
              data-testid="second-factor-confirm"
              className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2"
            >
              {t('confirm')}
            </button>
          </form>
        </>
      ) : (
        <form action="/api/account/second-factor/enable" method="post">
          <input type="hidden" name="locale" value={locale} />
          <button
            type="submit"
            data-testid="second-factor-start"
            className="rounded-[var(--radius-sm)] border border-[var(--line)] px-3 py-2"
          >
            {t('start')}
          </button>
        </form>
      )}
    </div>
  );
}
