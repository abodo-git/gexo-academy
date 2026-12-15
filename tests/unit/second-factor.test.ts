/** Who is asked for a second factor, and when sign-in must stop for one. */
import { describe, expect, it } from 'vitest';
import {
  requiresSecondFactor,
  SECOND_FACTOR_ROLES,
  secondFactorState,
  signInRefusal,
} from '@/modules/auth/second-factor';

describe('the second factor requirement', () => {
  it('is a list of roles, not a check buried in the sign-in code', () => {
    expect(SECOND_FACTOR_ROLES).toEqual(['admin', 'owner']);
    expect(requiresSecondFactor(['owner'])).toBe(true);
    expect(requiresSecondFactor(['admin'])).toBe(true);
    expect(requiresSecondFactor(['editor', 'learner'])).toBe(false);
    expect(requiresSecondFactor([])).toBe(false);
  });

  it('offers enrolment to an account that does not need it, rather than hiding it', () => {
    expect(secondFactorState({ roles: ['learner'], enrolled: false })).toBe('optional-not-enrolled');
    expect(secondFactorState({ roles: ['owner'], enrolled: false })).toBe('required-not-enrolled');
    expect(secondFactorState({ roles: ['owner'], enrolled: true })).toBe('enrolled');
  });

  it('stops a sign-in that enrolled and has not verified', () => {
    expect(signInRefusal({ roles: ['learner'], enrolled: true, verified: false })).toBe(
      'second-factor-required',
    );
    expect(signInRefusal({ roles: ['owner'], enrolled: true, verified: false })).toBe(
      'second-factor-required',
    );
    expect(signInRefusal({ roles: ['owner'], enrolled: true, verified: true })).toBeNull();
  });

  it('lets a required account in before it enrols, so it can reach the screen that enrols it', () => {
    expect(signInRefusal({ roles: ['owner'], enrolled: false, verified: false })).toBeNull();
  });
});
