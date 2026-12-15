/** What it takes to delete an account: the typed confirmation, and the one account that may not go. */
import { describe, expect, it } from 'vitest';
import { deletionRefusal } from '@/modules/users/delete';

const base = {
  signedIn: true,
  typed: 'learner@sample.invalid',
  email: 'learner@sample.invalid',
  isLastOwner: false,
};

describe('deleting an account', () => {
  it('needs a signed-in person', () => {
    expect(deletionRefusal({ ...base, signedIn: false })).toBe('not-signed-in');
  });

  it('needs the email typed, not a near miss', () => {
    expect(deletionRefusal({ ...base, typed: '' })).toBe('confirmation-mismatch');
    expect(deletionRefusal({ ...base, typed: 'learner@sample' })).toBe('confirmation-mismatch');
    expect(deletionRefusal({ ...base, typed: 'other@sample.invalid' })).toBe('confirmation-mismatch');
  });

  it('accepts the same address with stray spaces or capitals', () => {
    expect(deletionRefusal({ ...base, typed: '  Learner@Sample.Invalid ' })).toBeNull();
  });

  it('refuses the last owner, because an academy with nobody answerable for it is not a state to reach', () => {
    expect(deletionRefusal({ ...base, isLastOwner: true })).toBe('last-owner');
  });
});
