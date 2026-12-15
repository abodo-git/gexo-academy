import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { verifyCertificate } from '@/modules/certificates/service';

/** The public certificate page: what a stranger may see, and nothing else.
 *
 *  Keyed on the code alone, so it needs no session and says nothing about who else the holder is - a name as it
 *  was when the certificate was issued, the track, the date, the serial. An unknown or malformed code is a 404:
 *  a page that answers "not found" inside a certificate frame would look like a certificate that failed. */
export default async function VerifyPage({
  params,
}: {
  readonly params: Promise<{ locale: string; code: string }>;
}) {
  const { locale, code } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'verify' });
  const certificate = await verifyCertificate(code);
  if (!certificate) notFound();

  const date = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'long' }).format(
    certificate.issuedAt,
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="border-b border-[var(--line)] pb-4">
        <h1 className="m-0 text-[length:var(--fs-h1)]">{t('title')}</h1>
        <p className="mt-2 mb-0 text-[length:var(--fs-lg)] text-[var(--ink-muted)]">{t('lead')}</p>
      </header>

      <section
        className="flex flex-col gap-2 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-6"
        data-testid="certificate"
      >
        <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('holder')}</p>
        <p className="m-0 text-[length:var(--fs-h2)]" data-testid="certificate-holder">
          {certificate.holderName}
        </p>
        <p className="m-0 mt-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('track')}</p>
        <p className="m-0 text-[length:var(--fs-h3)]" data-testid="certificate-track">
          {certificate.trackTitle}
        </p>
        <p className="m-0 mt-2 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
          {t('issued')}: <span data-testid="certificate-date">{date}</span>
        </p>
        <p className="m-0 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">
          {t('serial')}: <span data-testid="certificate-serial">{certificate.serial}</span>
        </p>
      </section>
    </div>
  );
}
