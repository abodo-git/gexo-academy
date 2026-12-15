/**
 * Who has to prove a second time, and why it is a list.
 *
 * The two accounts worth a second factor are the ones that can edit courses and read the money. Requiring it of
 * everyone would put a step in front of a stranger on the screen where they decide whether to pay, so it is asked
 * of these roles and offered to anyone else who wants it.
 *
 * The requirement lives here as a list rather than as a check inside the sign-in code, so widening it to every
 * account later is a one-line change and not a second pass through the auth flow. Sign-in and the account page
 * both read this file; neither decides for itself.
 */
import type { Role } from '@/lib/policy';

export const SECOND_FACTOR_ROLES = ['admin', 'owner'] as const;

export function requiresSecondFactor(roles: readonly string[]): boolean {
  return roles.some((role) => (SECOND_FACTOR_ROLES as readonly string[]).includes(role));
}

export type SecondFactorState = 'enrolled' | 'pending-enrolment' | 'optional-not-enrolled';

/** What the account page shows, and what sign-in must insist on: one decision, read in both places. */
export function secondFactorState(input: {
  readonly roles: readonly string[];
  readonly enrolled: boolean;
}): SecondFactorState {
  if (input.enrolled) return 'enrolled';
  return requiresSecondFactor(input.roles) ? 'pending-enrolment' : 'optional-not-enrolled';
}

export type SignInRefusal = 'second-factor-required' | null;

/**
 * Whether this sign-in may proceed without a second step.
 *
 * Enrolled accounts always verify - a person who turned it on keeps it on. A required role that has not enrolled is
 * let in, and then held at enrolment (see `rolesWhilePending`): locking them out entirely would leave them no way
 * to enrol, and letting them work would put the leniency in the wrong place.
 */
export function signInRefusal(input: {
  readonly roles: readonly string[];
  readonly enrolled: boolean;
  readonly verified: boolean;
}): SignInRefusal {
  if (input.enrolled && !input.verified) return 'second-factor-required';
  return null;
}

/**
 * The roles an actor actually holds while its second factor is pending.
 *
 * This is the enforcement, and it is deliberately not a check someone has to remember: an account in a required
 * role that has not enrolled keeps no privileged role, so every `can()` in the product refuses by the same rule it
 * already uses for a learner - there is no capability left to forget to guard. The account page still answers,
 * because it needs only a session, and it is where enrolment happens.
 *
 * The alternative - a flag each capability has to consult - is one forgotten check away from an owner editing
 * courses without a second factor, which is the failure this exists to prevent.
 */
export function rolesWhilePending(input: {
  readonly roles: readonly Role[];
  readonly enrolled: boolean;
}): readonly Role[] {
  return secondFactorState({ roles: input.roles, enrolled: input.enrolled }) === 'pending-enrolment'
    ? input.roles.filter((role) => !(SECOND_FACTOR_ROLES as readonly string[]).includes(role))
    : input.roles;
}

/** Whether this request is the grace the owner asked for, so it can be logged rather than passing silently. */
export function pendingSecondFactor(input: {
  readonly roles: readonly Role[];
  readonly enrolled: boolean;
}): boolean {
  return secondFactorState({ roles: input.roles, enrolled: input.enrolled }) === 'pending-enrolment';
}
