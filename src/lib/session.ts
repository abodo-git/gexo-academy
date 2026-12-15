/**
 * Who is asking. One read of the session plus the role rows, shaped into the
 * Actor that can() takes. Server only.
 */
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { userRoles } from '@/db/schema';
import { secondFactorEnrolled, sessionProved } from '@/modules/auth/enrolment';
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
  const enrolled = await secondFactorEnrolled(current.user.id);

  // An enrolled account's session is worth nothing until a code has been given on it. Every role is withheld - not
  // only the privileged ones - because turning the second factor on is a promise about the whole account, and the
  // verify page needs only a session to answer.
  if (enrolled && !(await sessionProved(current.session.id))) {
    console.warn('second-factor pending: a session has not given a code yet', { userId: current.user.id });
    return {
      id: current.user.id,
      email: current.user.email,
      roles: [],
      grantedRoles: granted,
      secondFactorPendingVerify: true,
    };
  }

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
    grantedRoles: granted,
  };
}

/** The id of the session this request carries, for the one thing that is recorded per session rather than per
 *  person: that this session gave a second factor. */
export async function currentSessionId(): Promise<string | null> {
  const current = await auth.api.getSession({ headers: await headers() });
  return current?.session.id ?? null;
}
