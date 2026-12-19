import { getTranslations, setRequestLocale } from 'next-intl/server';
import { sendMagicLinkAction, signOutAction } from '@/app/[locale]/(auth)/actions';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Field } from '@/components/ui/field';
import { signInMailReady } from '@/lib/mail';
import { getActor } from '@/lib/session';
import { ensureProfile } from '@/modules/users/service';

export default async function LoginPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ sent?: string; error?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const query = await searchParams;
  const t = await getTranslations({ locale, namespace: 'auth' });
  const actor = await getActor();
  const mailReady = signInMailReady();

  if (actor) {
    await ensureProfile(actor.id, null);
    return (
      <section className="mx-auto flex max-w-[46ch] flex-col gap-5">
        <h1>{t('account')}</h1>
        <p className="m-0 text-[var(--ink-muted)]">
          {t('signedInAs')} <span dir="ltr">{actor.email}</span>
        </p>
        <form action={signOutAction}>
          <Button type="submit" variant="secondary">
            {t('logout')}
          </Button>
        </form>
      </section>
    );
  }

  return (
    <section className="mx-auto flex max-w-[46ch] flex-col gap-5">
      <h1>{t('title')}</h1>
      <p className="m-0 text-[var(--ink-muted)]">{t('lead')}</p>

      {query.sent ? <Callout tone="tip">{t('sentBody')}</Callout> : null}
      {query.error === 'invalid' ? <Callout tone="warning">{t('invalidEmail')}</Callout> : null}
      {query.error === 'failed' ? <Callout tone="warning">{t('failed')}</Callout> : null}
      {query.error === 'mail' ? <Callout tone="warning">{t('mailUnavailable')}</Callout> : null}
      {query.error === 'quota-day' ? <Callout tone="warning">{t('quotaDay')}</Callout> : null}
      {query.error === 'quota-month' ? <Callout tone="warning">{t('quotaMonth')}</Callout> : null}
      {query.error === 'quota-short' ? <Callout tone="warning">{t('quotaShort')}</Callout> : null}

      {mailReady ? (
        <form action={sendMagicLinkAction} className="flex flex-col gap-4">
          <input type="hidden" name="locale" value={locale} />
          <Field
            id="email"
            name="email"
            type="email"
            label={t('emailLabel')}
            hint={t('emailHint')}
            required
          />
          <Button type="submit">{t('submit')}</Button>
        </form>
      ) : (
        // No form at all: this deployment cannot send a link, so inviting somebody to ask for one would be a promise
        // the app cannot keep. The sentence says what is wrong and that it is not their address.
        <Callout tone="warning">{t('mailUnavailable')}</Callout>
      )}

      <p className="m-0 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{t('devOutbox')}</p>
    </section>
  );
}
