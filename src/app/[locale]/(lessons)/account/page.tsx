import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { secondFactorEnrolled } from '@/modules/auth/enrolment';
import { pendingSecondFactor } from '@/modules/auth/second-factor';
import { hasEntitlement } from '@/modules/billing/access';
import { listPayments } from '@/modules/billing/payments';
import { formatMoney } from '@/modules/billing/pricing';

/** The learner's own account: what they have, and what they paid.
 *
 *  There is no permission check here beyond the session, and none is needed: every query is scoped by
 *  `actor.email`, never by a parameter from the URL, so there is no id to tamper with. A visitor without a
 *  session is sent to the login page instead of a page about nobody. */
export default async function AccountPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ refused?: string }>;
}) {
  const { locale } = await params;
  const { refused } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'account' });

  const actor = await getActor();
  if (!actor) redirect(`/${locale}/login`);

  const entitled = await hasEntitlement(actor.email);

  // The held state, said in one sentence rather than shown as a refusal somewhere else. An account in a required
  // role that has not enrolled keeps no privileged role, so this is the only place it learns why.
  const enrolled = await secondFactorEnrolled(actor.id);
  const held = pendingSecondFactor({ roles: actor.grantedRoles ?? actor.roles, enrolled });
  const rows = await listPayments(actor.email);

  return (
    <section className="flex flex-col gap-8">
      <header>
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{actor.email}</p>
      </header>

      {actor.secondFactorPendingVerify ? (
        <p
          role="status"
          data-testid="second-factor-verify-pending"
          className="m-0 rounded-[var(--radius)] border border-[var(--danger)] p-3 text-[var(--danger)]"
        >
          {t('secondFactorVerifyPending')}{' '}
          <Link href="/account/second-factor/verify" className="no-underline">
            {t('secondFactorVerifyLink')}
          </Link>
        </p>
      ) : null}

      {held ? (
        <p
          role="status"
          data-testid="second-factor-held"
          className="m-0 rounded-[var(--radius)] border border-[var(--danger)] p-3 text-[var(--danger)]"
        >
          {t('secondFactorHeld')}
        </p>
      ) : null}

      <section>
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('accessTitle')}</h2>
        <p data-testid="account-access" className="mt-2 mb-0">
          {entitled ? t('hasAccess') : t('noAccess')}
        </p>
        <p className="mt-2 mb-0">
          <Link href="/subscribe" className="no-underline">
            {entitled ? t('manage') : t('subscribe')}
          </Link>
        </p>
      </section>

      {/* My data, in a file: no request to us, no waiting for a person to answer. */}
      <section data-testid="export">
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('exportTitle')}</h2>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{t('exportLead')}</p>
        <a
          href="/api/account/export"
          data-testid="export-link"
          className="mt-2 inline-block no-underline"
          download
        >
          {t('exportAction')}
        </a>
      </section>

      {/* Deleting my account: the words and the button, and a typed confirmation so it is never a slip. */}
      <section data-testid="delete-account">
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('deleteTitle')}</h2>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{t('deleteLead')}</p>
        {refused ? (
          <p className="mt-2 mb-0 text-[var(--danger)]" data-testid="delete-refused">
            {refused === 'confirmation-mismatch' ? t('deleteMismatch') : t('deleteRefusedOther')}
          </p>
        ) : null}
        <form action="/api/account/delete" method="post" className="mt-3 flex flex-wrap items-end gap-2">
          <input type="hidden" name="locale" value={locale} />
          <label className="flex flex-1 flex-col gap-1 text-[length:var(--fs-sm)]">
            {t('deleteConfirmLabel')}
            <input
              type="text"
              name="confirm"
              data-testid="delete-confirm"
              className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2"
            />
          </label>
          <button
            type="submit"
            data-testid="delete-submit"
            className="rounded-[var(--radius-sm)] border border-[var(--danger)] px-3 py-2 text-[var(--danger)]"
          >
            {t('deleteAction')}
          </button>
        </form>
      </section>

      <section>
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('paymentsTitle')}</h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-[var(--ink-muted)]">{t('noPayments')}</p>
        ) : (
          <ul className="mt-2 mb-0 flex list-none flex-col gap-2 p-0">
            {rows.map((payment) => (
              <li
                key={payment.paymentId}
                data-testid="payment-row"
                className="flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
              >
                <span className="font-mono text-[length:var(--fs-xs)]">
                  {payment.createdAt.toISOString().slice(0, 10)}
                </span>
                <span>{formatMoney(payment.amountMinor, payment.currency)}</span>
                <span className="text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                  {t(`status.${payment.status}`)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 mb-0 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{t('receiptNote')}</p>
      </section>
    </section>
  );
}
