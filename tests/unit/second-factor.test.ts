/** Who is asked for a second factor, and what a required account may do before it enrols. */
import { describe, expect, it } from 'vitest';
import {
  pendingSecondFactor,
  requiresSecondFactor,
  rolesWhilePending,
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
    expect(secondFactorState({ roles: ['owner'], enrolled: false })).toBe('pending-enrolment');
    expect(secondFactorState({ roles: ['owner'], enrolled: true })).toBe('enrolled');
  });

  it('withholds the privileged role until the account enrols, so no capability has to remember the rule', () => {
    expect(rolesWhilePending({ roles: ['owner', 'editor'], enrolled: false })).toEqual(['editor']);
    expect(rolesWhilePending({ roles: ['admin'], enrolled: false })).toEqual([]);
    expect(rolesWhilePending({ roles: ['owner'], enrolled: true })).toEqual(['owner']);
    expect(rolesWhilePending({ roles: ['editor', 'learner'], enrolled: false })).toEqual([
      'editor',
      'learner',
    ]);
  });

  it('marks the grace as a state, so it can be logged rather than passing silently', () => {
    expect(pendingSecondFactor({ roles: ['owner'], enrolled: false })).toBe(true);
    expect(pendingSecondFactor({ roles: ['owner'], enrolled: true })).toBe(false);
    expect(pendingSecondFactor({ roles: ['editor'], enrolled: false })).toBe(false);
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

  it('lets a required account in before it enrols, and then holds it at enrolment', () => {
    expect(signInRefusal({ roles: ['owner'], enrolled: false, verified: false })).toBeNull();
    expect(rolesWhilePending({ roles: ['owner'], enrolled: false })).toEqual([]);
  });
});
