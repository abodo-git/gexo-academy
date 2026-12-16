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

/**
 * The track a lesson belongs to, as a `Course` with the lesson as its part.
 *
 * A lesson is a page; the thing a person signs up for is the track. Saying so is what lets a search engine describe
 * the course rather than one page of it. The part carries `isAccessibleForFree` because a track can hold both kinds,
 * and a crawler that shows a paid lesson should show that it is paid.
 */
export function courseJsonLd(input: {
  readonly origin: string;
  readonly locale: string;
  readonly trackTitle: string;
  readonly lesson: {
    readonly slug: string;
    readonly title: string;
    readonly summary: string;
    readonly access: 'free' | 'paid';
  };
}): Record<string, unknown> {
  const { origin, locale, trackTitle, lesson } = input;
  const catalogue = `${origin}/${locale}/lessons`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: trackTitle,
    inLanguage: locale === 'ar' ? 'ar' : 'en',
    url: catalogue,
    provider: {
      '@type': 'EducationalOrganization',
      name: locale === 'ar' ? PROVIDER_NAME : PROVIDER_NAME_EN,
      url: origin,
    },
    hasPart: [
      {
        '@type': 'LearningResource',
        name: lesson.title,
        description: lesson.summary,
        url: `${catalogue}/${lesson.slug}`,
        inLanguage: locale === 'ar' ? 'ar' : 'en',
        isAccessibleForFree: lesson.access === 'free',
      },
    ],
  };
}

/** Where this page sits: home, the catalogue, the lesson. A result can then show a path instead of a bare url. */
export function breadcrumbJsonLd(input: {
  readonly origin: string;
  readonly locale: string;
  readonly lessonTitle: string;
  readonly slug: string;
  readonly homeLabel: string;
  readonly lessonsLabel: string;
}): Record<string, unknown> {
  const home = `${input.origin}/${input.locale}`;
  const catalogue = `${home}/lessons`;
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: input.homeLabel, item: home },
      { '@type': 'ListItem', position: 2, name: input.lessonsLabel, item: catalogue },
      { '@type': 'ListItem', position: 3, name: input.lessonTitle, item: `${catalogue}/${input.slug}` },
    ],
  };
}

/** Should a search engine index this lesson's page? Only when a visitor who is not signed in can read it. */
export function lessonIsIndexable(access: 'free' | 'paid'): boolean {
  return access === 'free';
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
