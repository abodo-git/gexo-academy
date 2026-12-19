/**
 * Authentication: Google, and a magic link that is only reachable when a mail provider is configured.
 *
 * Google is the primary door. The magic link is kept - it needs no Google account and it is the only way in for an
 * address that is not Google's - but a deployment with no mail provider does not register the plugin, so the route
 * does not exist and the page does not offer it. In development and test the link goes to the outbox, so the whole
 * flow runs without a provider.
 *
 * Account linking is left at the library's defaults on purpose: a Google sign-in is attached to the existing row when
 * the local row's email is verified, which every magic-link user's is (the plugin sets it at sign-up), so a person
 * who signed in by link and later by Google keeps one user id - and progress, entitlements, payments and
 * certificates all key on that id. Nothing here needs a switch.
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
import { sendMail, signInMailReady } from './mail';
import { googleSignInReady } from './sign-in';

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
  socialProviders: googleSignInReady()
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID as string,
          clientSecret: env.GOOGLE_CLIENT_SECRET as string,
        },
      }
    : undefined,
  plugins: [
    ...(signInMailReady()
      ? [
          magicLink({
            expiresIn: 60 * 15,
            storeToken: 'hashed',
            sendMagicLink: async ({ email, url }) => {
              // One seam, and it throws when mail is not configured rather than writing the link where nobody will
              // read it: a sign-in that cannot happen has to say so. `src/lib/mail.ts` explains the three modes.
              await sendMail({ to: email, subject: MAGIC_LINK_SUBJECT, body: url });
            },
          }),
        ]
      : []),
  ],
});
