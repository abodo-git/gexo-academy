/**
 * Authentication: email magic link, no password. The session cookie is the auth
 * library's. In development and test the link goes to the outbox, not an inbox,
 * so the whole flow runs without a mail provider.
 */
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { magicLink } from 'better-auth/plugins';
import { account, session, user, verification } from '@/db/schema';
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
    schema: { user, session, account, verification },
  }),
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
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
    magicLink({
      expiresIn: 60 * 15,
      storeToken: 'hashed',
      sendMagicLink: async ({ email, url }) => {
        await writeOutbox({ to: email, subject: MAGIC_LINK_SUBJECT, body: url });
      },
    }),
  ],
});
