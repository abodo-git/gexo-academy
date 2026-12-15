import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';
import { publishedLessonsForSitemap } from '@/modules/catalog/service';
import { lessonEntries, siteOrigin, staticEntries } from '@/modules/seo/sitemap';

// Built per request, from the database: a build-time sitemap would freeze the day it was compiled, and it
// cannot be built at all where the database is not running (the build box is one of those places).
export const dynamic = 'force-dynamic';

/** The sitemap: the pages a visitor can open, and nothing else. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = siteOrigin(env.SITE_URL, env.BETTER_AUTH_URL);
  const lessons = await publishedLessonsForSitemap();
  return [...staticEntries(origin), ...lessonEntries(origin, lessons)] as MetadataRoute.Sitemap;
}
