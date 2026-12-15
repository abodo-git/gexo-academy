/**
 * Who is asking. One read of the session plus the role rows, shaped into the
 * Actor that can() takes. Server only.
 */
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { user, userRoles } from '@/db/schema';
import { pendingSecondFactor, rolesWhilePending } from '@/modules/auth/second-factor';
import { auth } from './auth';
import { db } from './db';
import type { Actor, Role } from './policy';

export async function getActor(): Promise<Actor | null> {
  const current = await auth.api.getSession({ headers: await headers() });
  if (!current) return null;

  const rows = await db
    .select({ role: userRoles.role })
    .from(userRoles)
    .where(eq(userRoles.userId, current.user.id));

  const granted = rows.map((row) => row.role as Role);
  const enrolled = await isSecondFactorEnrolled(current.user.id);

  // The grace the owner asked for, in one place: a required role that has not enrolled keeps no privileged role,
  // so every capability in the product refuses by the rule it already had. Nothing here has to be remembered by
  // the code that guards an action, and the account page - which needs only a session - is where they enrol.
  if (pendingSecondFactor({ roles: granted, enrolled })) {
    console.warn('second-factor pending: privileged roles withheld until enrolment', {
      userId: current.user.id,
    });
  }

  return {
    id: current.user.id,
    email: current.user.email,
    roles: rolesWhilePending({ roles: granted, enrolled }),
  };
}

/** Whether this account has proved a TOTP secret once. One column read; false for an account that never enrolled. */
async function isSecondFactorEnrolled(userId: string): Promise<boolean> {
  const rows = await db
    .select({ enabled: user.twoFactorEnabled })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  return rows[0]?.enabled ?? false;
}
