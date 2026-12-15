import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { direction, routing } from '@/i18n/routing';
import '../globals.css';

/** Both families are self-hosted: no request leaves the page for a font. */
const bodyFont = localFont({
  src: [
    { path: '../../fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../../fonts/ibm-plex-sans-arabic-arabic-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-body',
  display: 'swap',
});

const headingFont = localFont({
  src: [
    { path: '../../fonts/amiri-400.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/amiri-700.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-heading',
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    title: t('title'),
    description: t('description'),
    alternates: { canonical: `/${locale}`, languages: { ar: '/ar', en: '/en' } },
    // The installable app: the manifest, and the two icons a phone asks for by name before it reads it.
    manifest: '/manifest.webmanifest',
    icons: {
      icon: [{ url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  readonly children: ReactNode;
  readonly params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'a11y' });
  const messages = await getMessages({ locale });

  return (
    <html lang={locale} dir={direction(locale)} className={`${bodyFont.variable} ${headingFont.variable}`}>
      <body className="min-h-dvh bg-[var(--ground)] text-[var(--ink)]">
        <NextIntlClientProvider locale={locale} messages={messages}>
          <a
            href="#main"
            className="absolute -top-20 z-50 bg-[var(--accent)] px-4 py-2 text-[var(--accent-ink)] focus:top-2 focus:start-2"
          >
            {t('skipToContent')}
          </a>
          <SiteHeader locale={locale} />
          <main id="main" className="mx-auto w-full max-w-[var(--wrap)] px-5 py-10">
            {children}
          </main>
          <SiteFooter locale={locale} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
