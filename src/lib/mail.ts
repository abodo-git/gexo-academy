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
 *
 * A refused send is not one thing. Resend answers 429 with `daily_quota_exceeded` or `monthly_quota_exceeded` when the
 * plan's allowance is used up, and it neither queues nor retries that message: the mail is simply not sent, and asking
 * again today cannot help. That is a different sentence from "we could not send it, try again", so it is a different
 * error here and a different answer on the sign-in page. The provider's own code goes to the log; the person gets the
 * wait, not the code.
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

/** How long the person has to wait: the rest of today, the rest of the month, or (for a plain rate limit) a moment. */
export type MailQuotaWindow = 'day' | 'month' | 'short';

/** The provider accepted the request and refused the mail because the allowance is gone. `providerCode` is the
 *  provider's own word for it, kept for the log; it never reaches a person. */
export class MailQuotaExceededError extends Error {
  constructor(
    readonly providerCode: string,
    readonly window: MailQuotaWindow,
  ) {
    super(`the mail provider's quota stopped this message (${providerCode})`);
    this.name = 'MailQuotaExceededError';
  }
}

/** Resend's refusal codes: `daily_quota_exceeded`, `monthly_quota_exceeded`, and `rate_limit_exceeded` for a burst.
 *  Anything else on a 429 is still a "not now", so it falls back to the shortest wait rather than to "failed". */
export function quotaWindowFromCode(code: string): MailQuotaWindow {
  if (code === 'daily_quota_exceeded') return 'day';
  if (code === 'monthly_quota_exceeded') return 'month';
  return 'short';
}

/** The provider's code out of a refusal body, without trusting its shape: Resend puts it in `name`, some providers in
 *  `code`, and a body that is not JSON gets no code at all. Never throws on a body that is not JSON. */
export function providerErrorCode(body: string): string {
  try {
    const parsed: unknown = JSON.parse(body);
    if (parsed && typeof parsed === 'object') {
      const record = parsed as Record<string, unknown>;
      for (const key of ['name', 'code', 'type', 'error']) {
        const value = record[key];
        if (typeof value === 'string' && value.length > 0) return value;
      }
    }
  } catch {
    // Not JSON: the status code is all we have, and the caller still knows it was a 429.
  }
  return 'unknown';
}

/** What the sign-in page should say about a failed send. Pure, so the mapping from error to sentence is tested
 *  directly rather than only through a running deployment. */
export type MailFailure = 'mail' | 'quota-day' | 'quota-month' | 'quota-short' | 'failed';

export function mailFailureFrom(error: unknown): MailFailure {
  // The instance check can miss when the error crossed a bundle boundary, so the name is checked too.
  const name = error instanceof Error ? error.name : '';
  if (error instanceof MailNotConfiguredError || name === 'MailNotConfiguredError') return 'mail';
  if (error instanceof MailQuotaExceededError || name === 'MailQuotaExceededError') {
    const window = (error as MailQuotaExceededError).window;
    return window === 'day' ? 'quota-day' : window === 'month' ? 'quota-month' : 'quota-short';
  }
  return 'failed';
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
  if (response.status === 429) {
    // The allowance, not the address: Resend does not queue and does not retry this message, so there is nothing to
    // wait for but the window itself. The code is read off the body and carried to the log; the body is not logged,
    // because a provider's refusal can echo the address it refused.
    const code = providerErrorCode(await response.text());
    throw new MailQuotaExceededError(code, quotaWindowFromCode(code));
  }
  if (!response.ok) {
    throw new Error(`the mail provider refused the message: ${response.status} ${await response.text()}`);
  }
}
