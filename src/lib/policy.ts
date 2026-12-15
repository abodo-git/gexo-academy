/**
 * Permissions live here and nowhere else.
 *
 * One pure function, `can(actor, action, resource)`, called from the service
 * layer (never from a component). The UI may hide a button with it, but hiding a
 * button is a courtesy, not a rule: the service refuses.
 *
 * Rules that are not role rules, and must not be faked by a role:
 * - a paid lesson needs an entitlement row (entitlements, phase 5);
 * - a person may always read and update their own profile;
 * - an anonymous visitor may read the catalogue and free lessons.
 */

export const ROLES = ['learner', 'support', 'reviewer', 'editor', 'admin', 'owner'] as const;
export type Role = (typeof ROLES)[number];

export type Action =
  | 'catalog:read'
  | 'lesson:read'
  | 'profile:read'
  | 'profile:update'
  | 'lesson:create'
  | 'lesson:publish'
  | 'progress:update'
  | 'proof:submit'
  | 'proof:review'
  | 'price:manage'
  | 'admin:access'
  | 'audit:read'
  | 'role:manage';

export interface Actor {
  readonly id: string;
  readonly email: string;
  /** The roles this request may act with. A required second factor that has not been enrolled leaves these short. */
  readonly roles: readonly Role[];
  /** The roles the person actually holds, before any withholding: the account page needs them to say why. */
  readonly grantedRoles?: readonly Role[];
  /** True when the account is enrolled and this session has not given a code yet: every role is withheld until it
   *  does, and the only page that answers is the one that asks for it. */
  readonly secondFactorPendingVerify?: boolean;
}

export type Resource =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'lesson';
      readonly access: 'free' | 'paid';
      readonly entitled?: boolean;
      /** False for a draft: only people who edit content may read one. */
      readonly published?: boolean;
    }
  | { readonly kind: 'profile'; readonly ownerId: string };

type MatrixAction = Exclude<Action, 'catalog:read' | 'lesson:read' | 'profile:read' | 'profile:update'>;

/** Every role that may perform an action. Anonymous visitors are settled before this table. */
const ROLE_MATRIX: Readonly<Record<MatrixAction, readonly Role[]>> = {
  'lesson:create': ['editor', 'admin', 'owner'],
  'lesson:publish': ['admin', 'owner'],
  // Everyone signed in keeps their own progress; an anonymous visitor has none to keep.
  'progress:update': ['learner', 'support', 'reviewer', 'editor', 'admin', 'owner'],
  'proof:submit': ['learner', 'support', 'reviewer', 'editor', 'admin', 'owner'],
  // The table in `references/07` gives an editor the right to review proofs as well as write
  // them, and the matrix was missing that role. `tests/unit/role-matrix.test.ts` now compares
  // this table with the specification row by row, so the next divergence fails there.
  'proof:review': ['reviewer', 'editor', 'admin', 'owner'],
  'price:manage': ['owner'],
  'admin:access': ['support', 'reviewer', 'editor', 'admin', 'owner'],
  'role:manage': ['owner'],
  // The permissions table gives reading the audit log to admin and owner.
  'audit:read': ['admin', 'owner'],
};

/** The roles the table gives one action, for the guard that compares it with the specification. */
export function rolesForAction(action: MatrixAction): readonly Role[] {
  return ROLE_MATRIX[action];
}

/** People who may read a draft: the same people who may create a lesson. */
const CONTENT_EDITORS: readonly Role[] = ROLE_MATRIX['lesson:create'];

/** People who may act on another person's profile. */
const PROFILE_SUPPORT: readonly Role[] = ['support', 'admin', 'owner'];

/** A person with no role row is a learner: the default is implicit, not stored. */
export function effectiveRoles(actor: Actor): readonly Role[] {
  return actor.roles.length > 0 ? actor.roles : ['learner'];
}

export function can(actor: Actor | null, action: Action, resource: Resource = { kind: 'none' }): boolean {
  if (action === 'catalog:read') return true;

  if (action === 'lesson:read') {
    if (resource.kind !== 'lesson') return false;
    // A draft is not a lesson yet: an editor reads it to check the import, nobody
    // else reads it at all.
    if (resource.published === false) {
      return actor !== null && CONTENT_EDITORS.some((role) => effectiveRoles(actor).includes(role));
    }
    if (resource.access === 'free') return true;
    return actor !== null && resource.entitled === true;
  }

  if (actor === null) return false;

  if (action === 'profile:read' || action === 'profile:update') {
    if (resource.kind !== 'profile') return false;
    if (resource.ownerId === actor.id) return true;
    return effectiveRoles(actor).some((role) => PROFILE_SUPPORT.includes(role));
  }

  const allowed = ROLE_MATRIX[action];
  return effectiveRoles(actor).some((role) => allowed.includes(role));
}
