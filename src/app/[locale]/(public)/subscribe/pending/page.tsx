import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { getActor } from '@/lib/session';
import { hasEntitlement } from '@/modules/billing/access';

/** Where the provider sends someone back to, before its webhook has arrived.
 *
 *  Ref 08 is explicit: access is never granted from the return page. This page reads the entitlement
 *  once and says the truth - «جارٍ تأكيد الدفع» while there is none, «تم» once the webhook has landed -
 *  and offers one link to check again, instead of a polling loop that would hammer the database for a
 *  decision that is not ours. */
export default async function PendingPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'subscribe' });

  const actor = await getActor();
  const entitled = actor ? await hasEntitlement(actor.email) : false;

  return (
    <section className="flex flex-col gap-4">
      <h1 className="m-0 text-[length:var(--fs-h1)]">{t('pendingTitle')}</h1>
      <p data-testid="pending-state" className="m-0 text-[var(--ink-muted)]">
        {entitled ? t('pendingDone') : t('pendingWaiting')}
      </p>
      <p className="m-0">
        <Link href="/subscribe/pending" className="no-underline">
          {t('pendingCheck')}
        </Link>
      </p>
    </section>
  );
}
