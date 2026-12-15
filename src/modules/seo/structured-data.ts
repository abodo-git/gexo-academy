/**
 * Structured data: the facts a search engine may print, said once in the page instead of guessed.
 *
 * Only what is true of a lesson goes in: its name, its summary, the language it is written in, whether a person
 * can read it for free, and the academy as the provider. No ratings are declared here - an aggregate rating we
 * publish about ourselves is the one field that gets a site penalised when it is not backed by visible reviews.
 */
export const PROVIDER_NAME = 'أكاديمية جيكسو';
export const PROVIDER_NAME_EN = 'Gexo Academy';

export interface LessonFacts {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly access: 'free' | 'paid';
  readonly locale: string;
  readonly origin: string;
  readonly publishedAt?: Date;
}

export function lessonJsonLd(facts: LessonFacts): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'LearningResource',
    name: facts.title,
    description: facts.summary,
    inLanguage: facts.locale === 'ar' ? 'ar' : 'en',
    isAccessibleForFree: facts.access === 'free',
    url: `${facts.origin}/${facts.locale}/lessons/${facts.slug}`,
    ...(facts.publishedAt ? { datePublished: facts.publishedAt.toISOString() } : {}),
    provider: {
      '@type': 'EducationalOrganization',
      name: facts.locale === 'ar' ? PROVIDER_NAME : PROVIDER_NAME_EN,
      url: facts.origin,
    },
  };
}

/** The academy itself, for the home page: a name, a url, and what it is. */
export function organizationJsonLd(origin: string, locale: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: locale === 'ar' ? PROVIDER_NAME : PROVIDER_NAME_EN,
    url: origin,
  };
}

/** The canonical url of a lesson, and its other language: the two facts `alternates` needs. */
export function lessonAlternates(
  origin: string,
  locale: string,
  slug: string,
): { readonly canonical: string; readonly languages: Record<string, string> } {
  return {
    canonical: `${origin}/${locale}/lessons/${slug}`,
    languages: { ar: `${origin}/ar/lessons/${slug}`, en: `${origin}/en/lessons/${slug}` },
  };
}
