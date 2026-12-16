import { describe, expect, it } from 'vitest';
import { MailNotConfiguredError, mailMode, mailRequest, sendMail, signInMailReady } from '@/lib/mail';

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
