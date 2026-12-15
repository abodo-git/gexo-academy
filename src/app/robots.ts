import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';
import { siteOrigin } from '@/modules/seo/sitemap';

/** Robots: everything a person can reach may be indexed; the admin and account areas may not. */
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin(env.SITE_URL, env.BETTER_AUTH_URL);
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow: ['/ar/admin', '/en/admin', '/ar/me', '/en/me', '/api/'] },
    ],
    sitemap: `${origin}/sitemap.xml`,
  };
}
