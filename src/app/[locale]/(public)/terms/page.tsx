import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { LegalPageView } from '@/components/legal-page';
import { DRAFT_NOTICE, TERMS } from '@/content/legal';

/** The terms, as a draft, for the same reason as the privacy policy: a claim in public before it is reviewed. */
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function TermsPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const key = locale === 'en' ? 'en' : 'ar';
  return <LegalPageView page={TERMS[key]} notice={DRAFT_NOTICE[key]} testId="terms" />;
}
