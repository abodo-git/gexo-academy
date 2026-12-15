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
export const SECOND_FACTOR_ROLES = ['admin', 'owner'] as const;

export function requiresSecondFactor(roles: readonly string[]): boolean {
  return roles.some((role) => (SECOND_FACTOR_ROLES as readonly string[]).includes(role));
}

export type SecondFactorState =
  | 'enrolled'
  | 'required-not-enrolled'
  | 'optional-not-enrolled'
  | 'not-required';

/** What the account page shows, and what sign-in must insist on: one decision, read in both places. */
export function secondFactorState(input: {
  readonly roles: readonly string[];
  readonly enrolled: boolean;
}): SecondFactorState {
  const required = requiresSecondFactor(input.roles);
  if (input.enrolled) return 'enrolled';
  return required ? 'required-not-enrolled' : 'optional-not-enrolled';
}

export type SignInRefusal = 'second-factor-required' | null;

/**
 * Whether this sign-in may proceed without a second step.
 *
 * Enrolled accounts always verify - a person who turned it on keeps it on. A required role that has not enrolled
 * yet is let in and told to enrol: locking them out of the academy before they can reach the enrolment screen is a
 * worse failure than one sign-in without a code, and the account page shows the requirement until they do it.
 */
export function signInRefusal(input: {
  readonly roles: readonly string[];
  readonly enrolled: boolean;
  readonly verified: boolean;
}): SignInRefusal {
  if (input.enrolled && !input.verified) return 'second-factor-required';
  return null;
}
