/**
 * The embed allowlist: which hosts an `embed-sim` block may load.
 *
 * An embed is third-party code running inside a lesson page, so the surface is
 * small on purpose and it is not an author's decision. It ships with a named set
 * so the block works on day one for what the curriculum actually needs, and an
 * admin widens it in settings, where the change is recorded in the audit log.
 *
 * The linter reads this list as its default; the settings row overrides it at
 * runtime, so a lesson that passes lint with the shipped list keeps passing when
 * an admin adds a host, and a lesson that needs a new host fails with a message
 * that names the way to get one.
 */
export const TRUSTED_EMBED_HOSTS: readonly string[] = [
  'docs.google.com',
  'sheets.google.com',
  'excalidraw.com',
  'www.desmos.com',
  'www.geogebra.org',
];

/** What the author is told to do when a host is not on the list. A refusal that
 *  names no route is the same as no control at all. */
export const EMBED_REFUSAL_HINT =
  'ask an admin to add the host to the embed allowlist; only an admin can widen it, and the change is recorded in the audit log';

export function isTrustedEmbedHost(src: string, allowlist: readonly string[] = TRUSTED_EMBED_HOSTS): boolean {
  let host: string;
  try {
    const url = new URL(src);
    if (url.protocol !== 'https:') return false;
    host = url.hostname.toLowerCase();
  } catch {
    return false;
  }
  return allowlist.some((allowed) => {
    const candidate = allowed.toLowerCase();
    return host === candidate || host.endsWith('.' + candidate);
  });
}
