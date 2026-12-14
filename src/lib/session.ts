/**
 * Who is asking. One read of the session plus the role rows, shaped into the
 * Actor that can() takes. Server only.
 */
import { eq } from 'drizzle-orm';
import { headers } from 'next/headers';
import { userRoles } from '@/db/schema';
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

  return {
    id: current.user.id,
    email: current.user.email,
    roles: rows.map((row) => row.role as Role),
  };
}
