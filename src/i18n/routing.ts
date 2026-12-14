import { defineRouting } from 'next-intl/routing';

/**
 * Arabic is the original and the default; English is prepared, not translated
 * after the fact. Locale detection is off on purpose: a visitor lands in Arabic.
 */
export const routing = defineRouting({
  locales: ['ar', 'en'],
  defaultLocale: 'ar',
  localePrefix: 'always',
  localeDetection: false,
});

export type Locale = (typeof routing.locales)[number];

export const direction = (locale: string): 'rtl' | 'ltr' => (locale === 'ar' ? 'rtl' : 'ltr');
