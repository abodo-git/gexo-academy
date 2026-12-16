/**
 * The one place a link is written, and why it is ours rather than the library's.
 *
 * `next-intl`'s `Link` knows the locale because a client provider hands it one, and that provider ships the
 * translation runtime to every page - measured at 12.9KB of the 155KB budget, against 8KB for all of this app's own
 * JavaScript. A link does not need a message formatter to know where it points: the server knows the locale of the
 * request, and the routing here is `localePrefix: 'always'`, so a prefix is the whole job.
 *
 * This is a server component on purpose. It reads the locale from the request, so it can only be rendered on the
 * server - which is where every link in this app is written. If a client component ever needs one, it needs a
 * different answer than this, not a change to this file.
 */
import NextLink from 'next/link';
import { getLocale } from 'next-intl/server';
import type { ComponentProps } from 'react';

type LinkProps = Omit<ComponentProps<typeof NextLink>, 'href'> & {
  readonly href: string;
  /** Which tree the link points into: the current one, unless a language switcher says otherwise. */
  readonly locale?: string;
};

export async function Link({ href, locale, ...rest }: LinkProps) {
  const target = locale ?? (await getLocale());
  // An absolute url or an anchor is already somewhere: only a path is ours to prefix.
  const path = href.startsWith('/') ? `/${target}${href === '/' ? '' : href}` : href;
  return <NextLink href={path} {...rest} />;
}
