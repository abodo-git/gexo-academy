import type { MetadataRoute } from 'next';

/** The installable app: a name, a start page, and the colours the product already uses.
 *
 *  Arabic is the original, so the manifest speaks Arabic first: a person who installs the academy gets its name
 *  and its direction on the home screen, not a translation of them. The icons are drawn marks (three ascending
 *  bars) rather than lettering, so they need no shaping and read the same in both languages. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'أكاديمية جيكسو',
    short_name: 'جيكسو',
    description: 'مسارات قصيرة تعلّمك مهمة واحدة في كل درس، بإثبات لا باختبار.',
    lang: 'ar',
    dir: 'rtl',
    start_url: '/ar',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#0b6b5a',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
