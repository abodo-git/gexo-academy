/**
 * What a crawler is told about this site: the pages that exist, and the fact that two languages are the same page.
 *
 * Two rules, and both are about not lying to a crawler.
 *
 * 1. Only what a visitor can actually open is listed. A draft in a sitemap is a promise of a page that answers
 *    404, which is the one thing a sitemap must never do.
 * 2. The two languages of a page point at each other through `alternates.languages`, so a search engine indexes
 *    one page in two languages instead of two pages that look duplicated.
 *
 * The origin comes from `SITE_URL`: a sitemap needs absolute urls, and a relative one is silently ignored.
 */
export const SITE_PATHS = ['', '/lessons', '/search', '/subscribe'] as const;

export const LOCALES = ['ar', 'en'] as const;

export interface SitemapEntry {
  readonly url: string;
  readonly lastModified?: Date;
  readonly alternates: { readonly languages: Record<string, string> };
}

/** The language alternates of one path, including the path itself in each language. */
export function alternatesFor(origin: string, path: string): { readonly languages: Record<string, string> } {
  const languages: Record<string, string> = {};
  for (const locale of LOCALES) languages[locale] = `${origin}/${locale}${path}`;
  return { languages };
}

/** The fixed pages, in both languages. */
export function staticEntries(origin: string): readonly SitemapEntry[] {
  return LOCALES.flatMap((locale) =>
    SITE_PATHS.map((path) => ({
      url: `${origin}/${locale}${path}`,
      alternates: alternatesFor(origin, path),
    })),
  );
}

/** One entry per published lesson, in both languages, dated by the day it was published. */
export function lessonEntries(
  origin: string,
  lessons: readonly { readonly slug: string; readonly publishedAt: Date }[],
): readonly SitemapEntry[] {
  return LOCALES.flatMap((locale) =>
    lessons.map((lesson) => ({
      url: `${origin}/${locale}/lessons/${lesson.slug}`,
      lastModified: lesson.publishedAt,
      alternates: alternatesFor(origin, `/lessons/${lesson.slug}`),
    })),
  );
}

/** The origin to print in an absolute url, with the trailing slash trimmed so paths concatenate cleanly. */
export function siteOrigin(configured: string | undefined, fallback: string): string {
  return (configured ?? fallback).replace(/\/+$/, '');
}
