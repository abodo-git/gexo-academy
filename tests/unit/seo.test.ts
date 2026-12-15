/** What the crawler is told: the pages that exist, in both languages, and the facts of one lesson. */
import { describe, expect, it } from 'vitest';
import { alternatesFor, lessonEntries, siteOrigin, staticEntries } from '@/modules/seo/sitemap';
import { lessonAlternates, lessonJsonLd, organizationJsonLd } from '@/modules/seo/structured-data';

const origin = 'https://gexo.test';

describe('the sitemap', () => {
  it('lists every fixed page in both languages, and no draft', () => {
    const entries = staticEntries(origin);
    expect(entries).toHaveLength(8);
    expect(entries.map((entry) => entry.url)).toContain(`${origin}/ar/lessons`);
    expect(entries.map((entry) => entry.url)).toContain(`${origin}/en/search`);
  });

  it('gives each lesson one entry per language, dated by the day it was published', () => {
    const at = new Date('2026-12-15T09:00:00Z');
    const entries = lessonEntries(origin, [{ slug: 'start-01', publishedAt: at }]);
    expect(entries.map((entry) => entry.url)).toEqual([
      `${origin}/ar/lessons/start-01`,
      `${origin}/en/lessons/start-01`,
    ]);
    expect(entries[0]?.lastModified).toBe(at);
  });

  it('points the two languages at each other', () => {
    expect(alternatesFor(origin, '/lessons/x').languages).toEqual({
      ar: `${origin}/ar/lessons/x`,
      en: `${origin}/en/lessons/x`,
    });
  });

  it('never prints a double slash when the configured origin ends with one', () => {
    expect(siteOrigin('https://gexo.test/', origin)).toBe('https://gexo.test');
    expect(siteOrigin(undefined, origin)).toBe(origin);
  });
});

describe('the structured data of a lesson', () => {
  it('says the name, the language, and whether it is free - and declares no rating of itself', () => {
    const data = lessonJsonLd({
      slug: 'start-01',
      title: 'جرّب ست مهام',
      summary: 'ست مهام قبل أن تتعلم.',
      access: 'free',
      locale: 'ar',
      origin,
    });
    expect(data['@type']).toBe('LearningResource');
    expect(data.inLanguage).toBe('ar');
    expect(data.isAccessibleForFree).toBe(true);
    expect(data.url).toBe(`${origin}/ar/lessons/start-01`);
    expect(data).not.toHaveProperty('aggregateRating');
  });

  it('marks a paid lesson as not free, and dates it when it has a date', () => {
    const at = new Date('2026-12-15T09:00:00Z');
    const data = lessonJsonLd({
      slug: 'p',
      title: 'p',
      summary: 's',
      access: 'paid',
      locale: 'en',
      origin,
      publishedAt: at,
    });
    expect(data.isAccessibleForFree).toBe(false);
    expect(data.datePublished).toBe(at.toISOString());
  });

  it('names the academy, in the language of the page', () => {
    expect(organizationJsonLd(origin, 'ar').name).toBe('أكاديمية جيكسو');
    expect(organizationJsonLd(origin, 'en').name).toBe('Gexo Academy');
  });

  it('gives one canonical url per language pair', () => {
    expect(lessonAlternates(origin, 'ar', 'x')).toEqual({
      canonical: `${origin}/ar/lessons/x`,
      languages: { ar: `${origin}/ar/lessons/x`, en: `${origin}/en/lessons/x` },
    });
  });
});
