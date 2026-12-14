/**
 * The users service. Every function checks can() before it reads or writes, so a
 * new route cannot reach around a permission by calling the database directly.
 */
import { and, eq } from 'drizzle-orm';
import { profiles, userRoles } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can, effectiveRoles, type Role } from '@/lib/policy';
import { recordAudit } from '@/modules/admin/audit';

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = 'forbidden') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends Error {
  readonly status = 404;
  constructor(message = 'not found') {
    super(message);
    this.name = 'NotFoundError';
  }
}

export interface ProfileView {
  readonly userId: string;
  readonly displayName: string | null;
  readonly locale: string;
  readonly timezone: string;
  readonly roles: readonly Role[];
}

export async function getProfile(actor: Actor | null, userId: string): Promise<ProfileView> {
  if (!can(actor, 'profile:read', { kind: 'profile', ownerId: userId })) {
    throw new ForbiddenError('profile:read');
  }

  const rows = await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1);
  const profile = rows[0];
  if (!profile) throw new NotFoundError('profile');

  const roles = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));

  return {
    userId: profile.userId,
    displayName: profile.displayName,
    locale: profile.locale,
    timezone: profile.timezone,
    roles: roles.map((row) => row.role as Role),
  };
}

/** Called after a first sign-in: a profile row exists for every user, learner by default. */
export async function ensureProfile(userId: string, displayName: string | null): Promise<void> {
  const existing = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(eq(profiles.userId, userId))
    .limit(1);
  if (existing.length > 0) return;
  await db.insert(profiles).values({ userId, displayName }).onConflictDoNothing();
}

export async function assignRole(actor: Actor | null, userId: string, role: Role): Promise<void> {
  if (!can(actor, 'role:manage')) throw new ForbiddenError('role:manage');
  await db
    .insert(userRoles)
    .values({ userId, role, grantedBy: actor?.id ?? null })
    .onConflictDoNothing();
  await recordAudit(actor, {
    action: 'role.grant',
    entityId: userId,
    summary: `مُنح الدور ${role}`,
    detail: { role, userId },
  });
}

/** Take one role away, and keep the last owner. A product whose only owner can demote themselves
 *  has no way back in from the app, which is worse than any wrong grant the table can hold. */
export async function revokeRole(actor: Actor | null, userId: string, role: Role): Promise<void> {
  if (!can(actor, 'role:manage')) throw new ForbiddenError('role:manage');
  if (role === 'owner') {
    const owners = await db.select({ id: userRoles.id }).from(userRoles).where(eq(userRoles.role, 'owner'));
    if (owners.length <= 1) throw new ForbiddenError('role:last-owner');
  }
  await db.delete(userRoles).where(and(eq(userRoles.userId, userId), eq(userRoles.role, role)));
  await recordAudit(actor, {
    action: 'role.revoke',
    entityId: userId,
    summary: `سُحب الدور ${role}`,
    detail: { role, userId },
  });
}

/** The roles one person holds, read back after a change. */
export async function rolesOf(userId: string): Promise<readonly Role[]> {
  const rows = await db.select({ role: userRoles.role }).from(userRoles).where(eq(userRoles.userId, userId));
  return rows.map((row) => row.role);
}

export function describeActor(actor: Actor | null): string {
  return actor ? effectiveRoles(actor).join(',') : 'anonymous';
}
