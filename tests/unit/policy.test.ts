import { describe, expect, it } from 'vitest';
import { type Actor, can, effectiveRoles } from '@/lib/policy';

const anonymous = null;
const learner: Actor = { id: 'u1', email: 'learner@example.test', roles: [] };
const editor: Actor = { id: 'u2', email: 'editor@example.test', roles: ['editor'] };
const reviewer: Actor = { id: 'u3', email: 'reviewer@example.test', roles: ['reviewer'] };
const admin: Actor = { id: 'u4', email: 'admin@example.test', roles: ['admin'] };
const owner: Actor = { id: 'u5', email: 'owner@example.test', roles: ['owner'] };

describe('can: the catalogue and lessons', () => {
  it('lets anyone read the catalogue, signed in or not', () => {
    expect(can(anonymous, 'catalog:read')).toBe(true);
    expect(can(learner, 'catalog:read')).toBe(true);
  });

  it('lets anyone read a free lesson', () => {
    expect(can(anonymous, 'lesson:read', { kind: 'lesson', access: 'free' })).toBe(true);
  });

  it('refuses a paid lesson to a visitor with no entitlement', () => {
    expect(can(anonymous, 'lesson:read', { kind: 'lesson', access: 'paid' })).toBe(false);
    expect(can(learner, 'lesson:read', { kind: 'lesson', access: 'paid' })).toBe(false);
  });

  it('allows a paid lesson only when the entitlement row says so, not because of a role', () => {
    expect(can(admin, 'lesson:read', { kind: 'lesson', access: 'paid' })).toBe(false);
    expect(can(learner, 'lesson:read', { kind: 'lesson', access: 'paid', entitled: true })).toBe(true);
  });
});

describe('can: profiles', () => {
  it('lets a person read their own profile', () => {
    expect(can(learner, 'profile:read', { kind: 'profile', ownerId: 'u1' })).toBe(true);
  });

  it('refuses another person profile to a learner', () => {
    expect(can(learner, 'profile:read', { kind: 'profile', ownerId: 'u2' })).toBe(false);
  });

  it('lets support, admin and owner read another profile', () => {
    for (const actor of [admin, owner]) {
      expect(can(actor, 'profile:read', { kind: 'profile', ownerId: 'u1' })).toBe(true);
    }
    expect(
      can({ id: 'u6', email: 's@example.test', roles: ['support'] }, 'profile:read', {
        kind: 'profile',
        ownerId: 'u1',
      }),
    ).toBe(true);
  });

  it('refuses a profile read to a visitor', () => {
    expect(can(anonymous, 'profile:read', { kind: 'profile', ownerId: 'u1' })).toBe(false);
  });
});

describe('can: the production actions', () => {
  it('lets an editor create a lesson but never publish one', () => {
    expect(can(editor, 'lesson:create')).toBe(true);
    expect(can(editor, 'lesson:publish')).toBe(false);
  });

  it('lets an admin publish', () => {
    expect(can(admin, 'lesson:publish')).toBe(true);
  });

  it('reserves price management to the owner', () => {
    expect(can(owner, 'price:manage')).toBe(true);
    expect(can(admin, 'price:manage')).toBe(false);
    expect(can(editor, 'price:manage')).toBe(false);
  });

  it('lets a reviewer review proofs and not publish', () => {
    expect(can(reviewer, 'proof:review')).toBe(true);
    expect(can(reviewer, 'lesson:publish')).toBe(false);
  });

  it('refuses every production action to a visitor and to a learner', () => {
    const actions = [
      'lesson:create',
      'lesson:publish',
      'proof:review',
      'price:manage',
      'admin:access',
      'role:manage',
    ] as const;
    for (const action of actions) {
      expect(can(anonymous, action)).toBe(false);
      expect(can(learner, action)).toBe(false);
    }
  });

  it('treats a person with no role row as a learner', () => {
    expect(effectiveRoles(learner)).toEqual(['learner']);
  });
});
