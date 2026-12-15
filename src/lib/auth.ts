/**
 * Authentication: email magic link, no password. The session cookie is the auth
 * library's. In development and test the link goes to the outbox, not an inbox,
 * so the whole flow runs without a mail provider.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink, twoFactor } from 'better-auth/plugins';
import { account, session, twoFactor as twoFactorTable, user, verification } from '@/db/schema';
import { ensureProfile } from '@/modules/users/service';
import { db } from './db';
import { env } from './env';
import { writeOutbox } from './outbox';

export const MAGIC_LINK_SUBJECT = 'Gexo Academy: your sign-in link';

export const auth = betterAuth({
  appName: 'Gexo Academy',
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user, session, account, verification, twoFactor: twoFactorTable },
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
    /**
     * The second factor. `allowPasswordless` is on because no account here has a password - sign-in is a magic link
     * - and the plugin otherwise asks for one before it will enrol a secret. Who is *required* to use it lives in
     * `src/modules/auth/second-factor.ts`, as a list rather than a check buried in this file.
     */
    twoFactor({ issuer: 'Gexo Academy', allowPasswordless: true }),
    magicLink({
      expiresIn: 60 * 15,
      storeToken: 'hashed',
      sendMagicLink: async ({ email, url }) => {
        await writeOutbox({ to: email, subject: MAGIC_LINK_SUBJECT, body: url });
      },
    }),
  ],
});
