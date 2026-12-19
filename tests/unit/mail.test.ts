import { describe, expect, it } from 'vitest';
import {
  MailNotConfiguredError,
  MailQuotaExceededError,
  mailFailureFrom,
  mailMode,
  mailRequest,
  providerErrorCode,
  quotaWindowFromCode,
  sendMail,
  signInMailReady,
} from '@/lib/mail';

/** The three modes of the one seam mail leaves by, and the rule that production cannot have the quiet one.
 *
 *  The bug this file exists for: the magic link was written to `.dev/outbox.jsonl` in every environment, so a
 *  deployment with no mail provider answered "link sent" while the link sat on a disk nobody reads.
 */
const message = { to: 'a@sample.invalid', subject: 'your link', body: 'https://example.test/verify/abc' };

describe('how mail leaves', () => {
  it('writes to the outbox in development', () => {
    expect(mailMode({ NODE_ENV: 'development' })).toBe('outbox');
    expect(mailMode({ NODE_ENV: 'test' })).toBe('outbox');
  });

  it('keeps the outbox for the gate, which runs next start and is therefore "production"', () => {
    expect(mailMode({ NODE_ENV: 'production', DEV_OUTBOX: '1' })).toBe('outbox');
  });

  it('refuses to invent a quiet mode in production', () => {
    expect(mailMode({ NODE_ENV: 'production' })).toBe('unconfigured');
  });

  it('takes an explicit provider over the default', () => {
    expect(mailMode({ NODE_ENV: 'production', MAIL_PROVIDER: 'http' })).toBe('http');
    expect(mailMode({ NODE_ENV: 'production', MAIL_PROVIDER: 'outbox' })).toBe('outbox');
  });
});

describe('whether the sign-in page may offer the form', () => {
  it('offers it wherever a link can actually leave', () => {
    expect(signInMailReady({ NODE_ENV: 'development' })).toBe(true);
    expect(signInMailReady({ NODE_ENV: 'production', DEV_OUTBOX: '1' })).toBe(true);
    expect(signInMailReady({ NODE_ENV: 'production', MAIL_PROVIDER: 'http' })).toBe(true);
  });

  it('refuses to invite anyone on a deployment that cannot send', () => {
    expect(signInMailReady({ NODE_ENV: 'production' })).toBe(false);
  });
});

describe('sending', () => {
  it('fails loudly when production has no provider, naming what to set', async () => {
    await expect(sendMail(message, { NODE_ENV: 'production' })).rejects.toBeInstanceOf(
      MailNotConfiguredError,
    );
    await expect(sendMail(message, { NODE_ENV: 'production' })).rejects.toThrow(/nobody can sign in/);
  });

  it('refuses a half-configured http provider rather than posting somewhere unknown', () => {
    expect(() =>
      mailRequest(message, { MAIL_PROVIDER: 'http', MAIL_ENDPOINT: 'https://mail.test/send' }),
    ).toThrow(/MAIL_API_KEY and MAIL_FROM/);
  });

  it('posts the message the provider expects, with the key in the header and not the body', async () => {
    const env = {
      MAIL_PROVIDER: 'http',
      MAIL_ENDPOINT: 'https://mail.test/send',
      MAIL_API_KEY: 'k-123',
      MAIL_FROM: 'academy@example.test',
    };
    const seen: { url: string; init: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init: RequestInit) => {
      seen.push({ url, init });
      return new Response('{}', { status: 200 });
    }) as unknown as typeof fetch;

    await sendMail(message, env, fakeFetch);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe('https://mail.test/send');
    const headers = seen[0]?.init.headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer k-123');
    const body = JSON.parse(String(seen[0]?.init.body)) as Record<string, string>;
    expect(body).toEqual({
      from: 'academy@example.test',
      to: 'a@sample.invalid',
      subject: 'your link',
      text: 'https://example.test/verify/abc',
    });
    expect(JSON.stringify(body)).not.toContain('k-123');
  });

  it('surfaces a provider refusal instead of reporting the mail as sent', async () => {
    const env = {
      MAIL_PROVIDER: 'http',
      MAIL_ENDPOINT: 'https://mail.test/send',
      MAIL_API_KEY: 'k',
      MAIL_FROM: 'academy@example.test',
    };
    const refusing = (async () => new Response('nope', { status: 401 })) as unknown as typeof fetch;
    await expect(sendMail(message, env, refusing)).rejects.toThrow(/refused the message: 401/);
  });
});

/** A refused send is not one failure. Resend answers 429 with `daily_quota_exceeded` or `monthly_quota_exceeded`
 *  when the plan's allowance is gone, and it neither queues nor retries that message: the mail is simply not sent,
 *  and asking again today cannot help. So the sign-in page has to say "later", not "try again", and the operator has
 *  to be able to tell the two windows apart in the log.
 */
describe('a send the provider refuses for quota', () => {
  const env = {
    MAIL_PROVIDER: 'http',
    MAIL_ENDPOINT: 'https://mail.test/send',
    MAIL_API_KEY: 'k',
    MAIL_FROM: 'no-reply@example.test',
  };
  const refusing = (status: number, body: string) =>
    (async () => new Response(body, { status })) as unknown as typeof fetch;

  it('reads the provider code out of the two body shapes and survives a body that is not JSON', () => {
    expect(providerErrorCode('{"statusCode":429,"name":"daily_quota_exceeded"}')).toBe(
      'daily_quota_exceeded',
    );
    expect(providerErrorCode('{"code":"monthly_quota_exceeded"}')).toBe('monthly_quota_exceeded');
    expect(providerErrorCode('<html>too many requests</html>')).toBe('unknown');
  });

  it('maps the daily and monthly codes to different waits', () => {
    expect(quotaWindowFromCode('daily_quota_exceeded')).toBe('day');
    expect(quotaWindowFromCode('monthly_quota_exceeded')).toBe('month');
    expect(quotaWindowFromCode('rate_limit_exceeded')).toBe('short');
  });

  it('throws the quota error, carrying the provider code and not the address', async () => {
    const error = await sendMail(
      message,
      env,
      refusing(429, '{"statusCode":429,"name":"daily_quota_exceeded","message":"quota"}'),
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(MailQuotaExceededError);
    const quota = error as MailQuotaExceededError;
    expect(quota.window).toBe('day');
    expect(quota.providerCode).toBe('daily_quota_exceeded');
    expect(quota.message).not.toContain('a@sample.invalid');
  });

  it('turns each refusal into the sentence the page will show', () => {
    expect(mailFailureFrom(new MailQuotaExceededError('daily_quota_exceeded', 'day'))).toBe('quota-day');
    expect(mailFailureFrom(new MailQuotaExceededError('monthly_quota_exceeded', 'month'))).toBe(
      'quota-month',
    );
    expect(mailFailureFrom(new MailQuotaExceededError('rate_limit_exceeded', 'short'))).toBe('quota-short');
    // The name alone is enough, because an error thrown inside the auth library can lose its prototype.
    const crossed = Object.assign(new Error('quota'), {
      name: 'MailQuotaExceededError',
      window: 'month',
    });
    expect(mailFailureFrom(crossed)).toBe('quota-month');
  });

  it('keeps every other refusal a plain failure, so a 500 is not reported as a quota', async () => {
    const error = await sendMail(message, env, refusing(500, 'boom')).catch((caught: unknown) => caught);
    expect(error).not.toBeInstanceOf(MailQuotaExceededError);
    expect(mailFailureFrom(error)).toBe('failed');
    expect(mailFailureFrom(new MailNotConfiguredError('no mail'))).toBe('mail');
  });
});
