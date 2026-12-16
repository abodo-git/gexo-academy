import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { LegalPageView } from '@/components/legal-page';
import { DRAFT_NOTICE, PRIVACY } from '@/content/legal';

/** The privacy policy, as a draft, marked as one and kept out of the index until the owner fills it and a lawyer
 *  reads it. A draft policy in a search result is worse than no policy: it is a claim made in public. */
export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function PrivacyPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const key = locale === 'en' ? 'en' : 'ar';
  return <LegalPageView page={PRIVACY[key]} notice={DRAFT_NOTICE[key]} testId="privacy" />;
}
