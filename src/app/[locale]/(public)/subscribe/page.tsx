import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { hasEntitlement } from '@/modules/billing/access';
import { formatMoney, listPricing, yearlySavingPercent } from '@/modules/billing/pricing';

/** The subscription page: what the database holds, and nothing else.
 *
 *  Ref 08's design rules are the shape of this page: two or three plans, the yearly one showing the
 *  saving computed from the rows, a short honest list of what is included, the free tier as a secondary
 *  button, the refund policy and the payment methods visible, and no countdown or fake urgency. Every
 *  amount comes from `listPricing()`: no price is written in this component. */
export default async function SubscribePage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'subscribe' });

  const actor = await getActor();
  const entitled = actor ? await hasEntitlement(actor.email) : false;
  const catalog = await listPricing();

  return (
    <section className="flex flex-col gap-8">
      <header>
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-3 mb-0 max-w-[52ch] text-[length:var(--fs-lg)] text-[var(--ink-muted)]">
          {t('lead')}
        </p>
        {entitled ? (
          <p
            role="status"
            data-testid="subscribe-entitled"
            className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
          >
            {t('entitled')}
          </p>
        ) : null}
      </header>

      <ul className="m-0 flex list-none flex-col gap-4 p-0 md:flex-row">
        {catalog.map((product) => {
          const monthly = product.prices.find((price) => price.interval === 'month');
          const yearly = product.prices.find((price) => price.interval === 'year');
          const saving = yearlySavingPercent(monthly, yearly);
          return (
            <li
              key={product.slug}
              data-testid="plan"
              className="flex-1 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4"
            >
              <p className="m-0 text-[length:var(--fs-h3)] font-bold">{product.title}</p>
              <ul className="mt-2 mb-0 flex list-none flex-col gap-2 p-0">
                {product.prices.map((price) => (
                  <li key={price.id} className="flex flex-col gap-1">
                    <span className="text-[length:var(--fs-lg)] font-bold">
                      {formatMoney(price.amountMinor, price.currency)}
                    </span>
                    <span className="text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                      {t(`interval.${price.interval}`)}
                      {price.interval === 'year' && saving !== null
                        ? ` · ${t('saving', { percent: saving })}`
                        : ''}
                    </span>
                    <form action="/api/billing/checkout" method="post" className="m-0">
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="priceId" value={price.id} />
                      <button
                        type="submit"
                        className="rounded-[var(--radius-sm)] border border-[var(--line-strong)] bg-[var(--surface-alt)] px-4 py-2 font-semibold"
                      >
                        {t('choose')}
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>

      <section>
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('includesTitle')}</h2>
        <ul className="mt-2 mb-0 flex list-disc flex-col gap-1 ps-6 text-[length:var(--fs-sm)]">
          <li>{t('includesOne')}</li>
          <li>{t('includesTwo')}</li>
          <li>{t('includesThree')}</li>
        </ul>
      </section>

      <p className="m-0">
        <Link href="/lessons" className="no-underline">
          {t('freeTier')}
        </Link>
      </p>

      <section className="rounded-[var(--radius)] border border-[var(--line)] p-4 text-[length:var(--fs-sm)]">
        <h2 className="m-0 text-[length:var(--fs-h3)] font-bold">{t('policyTitle')}</h2>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{t('refundPolicy')}</p>
        <p className="mt-1 mb-0 text-[var(--ink-muted)]">{t('paymentMethods')}</p>
      </section>

      <section>
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('faqTitle')}</h2>
        <dl className="mt-2 flex flex-col gap-3">
          <div>
            <dt className="font-semibold">{t('faqCancelQ')}</dt>
            <dd className="m-0 text-[var(--ink-muted)]">{t('faqCancelA')}</dd>
          </div>
          <div>
            <dt className="font-semibold">{t('faqProofsQ')}</dt>
            <dd className="m-0 text-[var(--ink-muted)]">{t('faqProofsA')}</dd>
          </div>
          <div>
            <dt className="font-semibold">{t('faqGroupQ')}</dt>
            <dd className="m-0 text-[var(--ink-muted)]">{t('faqGroupA')}</dd>
          </div>
        </dl>
      </section>
    </section>
  );
}
