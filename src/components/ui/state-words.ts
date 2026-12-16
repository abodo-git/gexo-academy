'use client';

/**
 * The four sentences a client boundary can say, without the translation runtime.
 *
 * An error boundary and a loading state are the only client components in this app that speak, and they used to say
 * it through `next-intl`. That import is what pulled the message formatter - 12.9KB of a 155KB budget - into the
 * JavaScript of every page. These are four strings that never change shape, so they live in the bundle and the
 * runtime does not.
 *
 * The locale comes from the path, which is how this app decides it everywhere else: `/en` is English and everything
 * else is Arabic, because the routing is `localePrefix: 'always'`.
 */
import { usePathname } from 'next/navigation';

export interface StateWords {
  readonly loading: string;
  readonly errorTitle: string;
  readonly errorBody: string;
  readonly retry: string;
}

const WORDS: Readonly<Record<'ar' | 'en', StateWords>> = {
  ar: {
    loading: 'جارٍ التحميل',
    errorTitle: 'تعذّر تحميل الصفحة',
    errorBody: 'لم يصلنا الرد. أعد المحاولة، وإن تكرّر فالمشكلة عندنا لا عندك.',
    retry: 'أعد المحاولة',
  },
  en: {
    loading: 'Loading',
    errorTitle: 'This page did not load',
    errorBody: 'We got no answer. Try again; if it repeats, the fault is ours, not yours.',
    retry: 'Try again',
  },
};

/** The words for the tree this page is in, shaped like the function `next-intl` gave the callers: a key in, a
 *  sentence out, so the components that use it did not change. */
export function useStateWords(): (key: keyof StateWords) => string {
  const pathname = usePathname() ?? '';
  const words = WORDS[pathname.startsWith('/en') ? 'en' : 'ar'];
  return (key) => words[key];
}
