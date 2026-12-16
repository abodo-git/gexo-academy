/**
 * Authentication: email magic link, no password. The session cookie is the auth
 * library's. In development and test the link goes to the outbox, not an inbox,
 * so the whole flow runs without a mail provider.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { account, session, user, verification } from '@/db/schema';
import { purgeExpiredSessions } from '@/modules/auth/session-retention';
import { ensureProfile } from '@/modules/users/service';
import { db } from './db';
import { env } from './env';
import { log } from './log';
import { sendMail } from './mail';

export const MAGIC_LINK_SUBJECT = 'Gexo Academy: your sign-in link';

export const auth = betterAuth({
  appName: 'Gexo Academy',
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification },
  }),
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  /**
   * The sign-in endpoint's own limit stays on everywhere but the gate.
   *
   * The browser tests sign in as two people once per viewport, and the fourth request
   * in a run was answered with "too many requests" - a test failing on a security
   * control it is not testing. The gate turns the limit off for its own run only; a
   * deployed server keeps it, which is the one place it does any work.
   */
  rateLimit: { enabled: process.env.GATE_RATE_LIMIT_OFF !== '1' },
  databaseHooks: {
    /** A session row carries the address the person signed in from, and the retention rule is that the address lives
     *  exactly as long as the row. Signing in is the moment the table is already being written, so it is when the
     *  expired rows go. A purge that fails must never cost someone their sign-in: the error is logged and swallowed,
     *  and the next sign-in - or the cron script - tries again. */
    session: {
      create: {
        after: async () => {
          try {
            await purgeExpiredSessions();
          } catch (error) {
            log.error({ event: 'session.purge-failed', reason: String(error) });
          }
        },
      },
    },
    user: {
      create: {
        // Every person gets a profile row at sign-up; the learner role is implicit.
        after: async (createdUser) => {
          await ensureProfile(createdUser.id, createdUser.name ?? null);
        },
      },
    },
  },
  plugins: [
    magicLink({
      expiresIn: 60 * 15,
      storeToken: 'hashed',
      sendMagicLink: async ({ email, url }) => {
        // One seam, and it throws when mail is not configured rather than writing the link where nobody will read
        // it: a sign-in that cannot happen has to say so. `src/lib/mail.ts` explains the three modes.
        await sendMail({ to: email, subject: MAGIC_LINK_SUBJECT, body: url });
      },
    }),
  ],
});
