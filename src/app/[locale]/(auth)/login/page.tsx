import { getTranslations, setRequestLocale } from 'next-intl/server';
import { sendMagicLinkAction, signOutAction } from '@/app/[locale]/(auth)/actions';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Field } from '@/components/ui/field';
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

      <form action={sendMagicLinkAction} className="flex flex-col gap-4">
        <input type="hidden" name="locale" value={locale} />
        <Field id="email" name="email" type="email" label={t('emailLabel')} hint={t('emailHint')} required />
        <Button type="submit">{t('submit')}</Button>
      </form>

      <p className="m-0 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{t('devOutbox')}</p>
    </section>
  );
}
