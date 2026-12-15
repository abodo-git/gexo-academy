import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import type { Actor } from '@/lib/policy';
import { can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { listIssuedCoupons } from '@/modules/billing/coupons';
import { formatMoney, listPricing } from '@/modules/billing/pricing';
import { createCouponAction } from './actions';

/** What is sold and what it costs, for the one role that may set a price.
 *
 *  Ref 08 puts pricing in the dashboard and keeps the amounts as integers in the minor unit, so this
 *  page prints what the database holds and nothing else: no price is written in a component, and the
 *  page a learner will see reads the same rows. */
export default async function PricingPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ issued?: string; refused?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'pricing' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'price:manage')) notFound();

  const catalog = await listPricing();
  const codes = await listIssuedCoupons();

  return (
    <section className="flex flex-col gap-8">
      <header>
        <h1 className="m-0 text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{t('lead')}</p>
      </header>

      {catalog.length === 0 ? (
        <p className="text-[var(--ink-muted)]">{t('empty')}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {catalog.map((product) => (
            <li
              key={product.slug}
              data-testid="pricing-product"
              className="rounded-[var(--radius)] border border-[var(--line)] p-4"
            >
              <p className="m-0 font-bold">{product.title}</p>
              <p className="m-0 mt-1 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
                {product.slug} · {t(`kind.${product.kind}`)} · {product.active ? t('active') : t('inactive')}
              </p>
              {product.prices.length === 0 ? (
                <p className="m-0 mt-2 text-[length:var(--fs-sm)] text-[var(--warn-ink)]">{t('noPrice')}</p>
              ) : (
                <ul className="mt-2 mb-0 flex list-none flex-col gap-1 p-0">
                  {product.prices.map((price) => (
                    <li key={price.id} data-testid="pricing-price" className="text-[length:var(--fs-sm)]">
                      {formatMoney(price.amountMinor, price.currency)} · {t(`interval.${price.interval}`)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}

      <section>
        <h2 className="text-[length:var(--fs-h3)] font-bold">{t('couponsTitle')}</h2>
        {query.issued ? (
          <p role="status" data-testid="coupon-issued" className="mt-2 mb-0">
            {t('issued')}: <span className="font-mono">{query.issued}</span>
          </p>
        ) : null}
        {query.refused ? (
          <p role="alert" className="mt-2 mb-0 text-[var(--warn-ink)]">
            {t('refused')}: {query.refused}
          </p>
        ) : null}
        {codes.length === 0 ? (
          <p className="mt-2 text-[var(--ink-muted)]">{t('noCoupons')}</p>
        ) : (
          <ul className="mt-2 mb-0 flex list-none flex-col gap-1 p-0">
            {codes.map((coupon) => (
              <li
                key={coupon.code}
                data-testid="pricing-coupon"
                className="font-mono text-[length:var(--fs-sm)]"
              >
                {coupon.code} ·{' '}
                {coupon.percentOff !== null
                  ? `${coupon.percentOff}%`
                  : coupon.amountOffMinor !== null
                    ? formatMoney(coupon.amountOffMinor, coupon.currency ?? '')
                    : t('noValue')}{' '}
                ·{' '}
                {coupon.maxRedemptions === null
                  ? t('unlimited')
                  : `${coupon.maxRedemptions - coupon.redemptions} ${t('remaining')}`}
              </li>
            ))}
          </ul>
        )}

        {/* Ref 08: coupons are created in the dashboard. One of a percentage or an amount, never
            both - the module refuses the pair, and this form says so in its labels rather than
            letting a person find out by submitting. */}
        <form
          action={createCouponAction}
          className="mt-4 flex flex-wrap items-end gap-3"
          data-testid="coupon-form"
        >
          <input type="hidden" name="locale" value={locale} />
          <Field id="code" name="code" label={t('codeLabel')} required />
          <Field id="percentOff" name="percentOff" label={t('percentLabel')} />
          <Field id="amountOffMinor" name="amountOffMinor" label={t('amountLabel')} />
          <Field id="currency" name="currency" label={t('currencyLabel')} />
          <Field id="maxRedemptions" name="maxRedemptions" label={t('limitLabel')} />
          <Button type="submit">{t('issue')}</Button>
        </form>
      </section>
    </section>
  );
}
