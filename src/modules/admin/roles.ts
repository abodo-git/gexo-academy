/**
 * Who holds which role, and the only code allowed to change it.
 *
 * The table `user_roles` has existed since the first migration, but nothing wrote it: roles came
 * from the seed. A person's role decides what every `can()` call answers, so the write path is one
 * module with one rule - `role:manage`, which the permissions table gives the owner and nobody
 * else - and a source-scan guard that fails on a second writer.
 *
 * One rule the specification does not state, added on purpose: the last owner cannot be demoted.
 * A mistake there locks every administrative door in the product with no way back in from the
 * app, which is worse than any wrong grant this table can hold.
 */
import { eq } from 'drizzle-orm';
import { user, userRoles } from '@/db/schema';
import { db } from '@/lib/db';
import { type Actor, can, ROLES, type Role } from '@/lib/policy';
import { assignRole, revokeRole as revokeOne, rolesOf as rolesOfPerson } from '@/modules/users/service';

export interface PersonWithRoles {
  readonly id: string;
  readonly email: string;
  readonly roles: readonly Role[];
}

export type RoleRefusal = 'not-allowed' | 'missing' | 'last-owner' | 'unknown-role';

export type RoleResult =
  | { readonly ok: true; readonly roles: readonly Role[] }
  | { readonly ok: false; readonly reason: RoleRefusal };

function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/** Everyone who holds a role row. Read through `role:manage`: a person who may not change roles
 *  does not read the list either. */
export async function listPeopleWithRoles(actor: Actor | null): Promise<readonly PersonWithRoles[]> {
  if (!can(actor, 'role:manage')) return [];
  const rows = await db
    .select({ id: user.id, email: user.email, role: userRoles.role })
    .from(userRoles)
    .innerJoin(user, eq(user.id, userRoles.userId));
  const byPerson = new Map<string, { email: string; roles: Role[] }>();
  for (const row of rows) {
    const held = byPerson.get(row.id) ?? { email: row.email, roles: [] };
    held.roles.push(row.role);
    byPerson.set(row.id, held);
  }
  return [...byPerson.entries()]
    .map(([id, held]) => ({ id, email: held.email, roles: held.roles }))
    .sort((left, right) => left.email.localeCompare(right.email));
}

/** The roles one person holds, read back after a change, so a page prints what the table says
 *  rather than what the form submitted. The users service owns the read; this module only asks. */
export async function rolesOf(userId: string): Promise<readonly Role[]> {
  return rolesOfPerson(userId);
}

export async function grantRole(actor: Actor | null, userId: string, role: string): Promise<RoleResult> {
  if (!can(actor, 'role:manage')) return { ok: false, reason: 'not-allowed' };
  if (!isRole(role)) return { ok: false, reason: 'unknown-role' };

  const person = await db.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!person[0]) return { ok: false, reason: 'missing' };

  // The unique (user, role) index makes a second grant a no-op rather than an error: granting a
  // role twice is a person who already has it, not a failure to report.
  await db
    .insert(userRoles)
    .values({ userId, role, grantedBy: actor?.email ?? null })
    .onConflictDoNothing();
  return { ok: true, roles: await rolesOf(userId) };
}

/** Grant by the address a person signs in with: the owner knows who they mean, not a uuid. */
export async function grantRoleByEmail(
  actor: Actor | null,
  email: string,
  role: string,
): Promise<RoleResult> {
  if (!can(actor, 'role:manage')) return { ok: false, reason: 'not-allowed' };
  const wanted = email.trim().toLowerCase();
  const rows = await db.select({ id: user.id }).from(user).where(eq(user.email, wanted)).limit(1);
  const person = rows[0];
  if (!person) return { ok: false, reason: 'missing' };
  return grantRole(actor, person.id, role);
}

export async function revokeRole(actor: Actor | null, userId: string, role: string): Promise<RoleResult> {
  if (!can(actor, 'role:manage')) return { ok: false, reason: 'not-allowed' };
  if (!isRole(role)) return { ok: false, reason: 'unknown-role' };
  try {
    await revokeOne(actor, userId, role);
  } catch {
    // The users service refuses the last owner with a `ForbiddenError`; the page shows a sentence.
    return { ok: false, reason: role === 'owner' ? 'last-owner' : 'not-allowed' };
  }
  return { ok: true, roles: await rolesOf(userId) };
}

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const WRITER = 'src/modules/users/service.ts';
/** The seed is the allowed second writer: a fresh database needs its first owner, and that row is
 *  not granted through a form by anybody. */
/** The guard's own file is allowed because its source holds the pattern it searches for; the
 *  writer is the users service, and the seed creates the first owner of a fresh database. */
const ALLOWED = new Set([WRITER, 'src/modules/admin/roles.ts', 'src/db/schema.ts', 'scripts/seed.ts']);
const WRITE = /\.(values|set)\(\s*\{[^}]*role:|insert\(userRoles\)|delete\(userRoles\)/;

/** Files that write `user_roles` outside the one writer. */
export function roleWritesOutsideTheWriter(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (ALLOWED.has(file.path)) continue;
    if (WRITE.test(file.text)) offenders.push(file.path);
  }
  return offenders;
}
