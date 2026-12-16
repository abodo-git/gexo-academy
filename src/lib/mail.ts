/**
 * How mail leaves this app: one seam, three states, and no silent third option.
 *
 * The magic link is the only way in. Until this file existed, `sendMagicLink` wrote the link to `.dev/outbox.jsonl`
 * in every environment - right in the gate, where a test reads it, and a lie in production, where nobody reads that
 * file and the person who asked for a link gets nothing while the request reports success. A sign-in that cannot
 * happen must say so.
 *
 * So the mode is explicit:
 *   - `outbox`       development and the gate: the link is written where a test can read it.
 *   - `http`         a provider that takes a JSON POST: `MAIL_ENDPOINT`, `MAIL_API_KEY`, `MAIL_FROM`.
 *   - `unconfigured` production with nothing chosen: `sendMail` throws, and the sign-in fails loudly.
 *
 * The HTTP shape is Resend's (`POST {from, to, subject, text}` with a bearer key), which is also what most providers
 * accept with small differences. A provider whose shape differs needs a branch here, not a different env var: the
 * request is the thing worth testing.
 */
import { writeOutbox } from './outbox';

export interface MailMessage {
  readonly to: string;
  readonly subject: string;
  readonly body: string;
}

export type MailMode = 'outbox' | 'http' | 'unconfigured';

export class MailNotConfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MailNotConfiguredError';
  }
}

/** Which of the three this process is in. `DEV_OUTBOX=1` keeps the gate working: it runs `next start`, so
 *  `NODE_ENV` is production there, and the gate must still be able to read the link it just asked for. */
export function mailMode(env: Record<string, string | undefined> = process.env): MailMode {
  if (env.MAIL_PROVIDER === 'http') return 'http';
  if (env.MAIL_PROVIDER === 'outbox') return 'outbox';
  if (env.NODE_ENV !== 'production' || env.DEV_OUTBOX === '1') return 'outbox';
  return 'unconfigured';
}

/** Can this deployment send a sign-in link at all? The sign-in page asks before it invites anyone to try: a form
 *  that cannot work is worse than a sentence saying why. */
export function signInMailReady(env: Record<string, string | undefined> = process.env): boolean {
  return mailMode(env) !== 'unconfigured';
}

/** The request the provider will see, so it can be asserted without a network. */
export function mailRequest(
  message: MailMessage,
  env: Record<string, string | undefined> = process.env,
): { readonly url: string; readonly init: RequestInit } {
  const url = env.MAIL_ENDPOINT ?? '';
  const key = env.MAIL_API_KEY ?? '';
  const from = env.MAIL_FROM ?? '';
  if (!url || !key || !from) {
    throw new MailNotConfiguredError(
      'MAIL_PROVIDER=http needs MAIL_ENDPOINT, MAIL_API_KEY and MAIL_FROM: without them nobody can sign in',
    );
  }
  return {
    url,
    init: {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ from, to: message.to, subject: message.subject, text: message.body }),
    },
  };
}

export async function sendMail(
  message: MailMessage,
  env: Record<string, string | undefined> = process.env,
  send: typeof fetch = fetch,
): Promise<void> {
  const mode = mailMode(env);
  if (mode === 'outbox') {
    await writeOutbox(message);
    return;
  }
  if (mode === 'unconfigured') {
    throw new MailNotConfiguredError(
      'mail is not configured, so this sign-in link cannot be delivered: set MAIL_PROVIDER=http with ' +
        'MAIL_ENDPOINT, MAIL_API_KEY and MAIL_FROM. Until then nobody can sign in on this deployment',
    );
  }
  const { url, init } = mailRequest(message, env);
  const response = await send(url, init);
  if (!response.ok) {
    throw new Error(`the mail provider refused the message: ${response.status} ${await response.text()}`);
  }
}
