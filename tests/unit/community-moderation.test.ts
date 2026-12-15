/** Who may hide a question or an answer, and the two refusals that keep the votes honest. */
import { describe, expect, it } from 'vitest';
import type { Actor } from '@/lib/policy';
import { moderationRefusal } from '@/modules/community/moderation';

const editor: Actor = { id: 'e1', email: 'editor@sample.invalid', roles: ['editor'] };
const learner: Actor = { id: 'l1', email: 'learner@sample.invalid', roles: ['learner'] };

describe('hiding a row', () => {
  it('needs a signed-in person', () => {
    expect(moderationRefusal({ actor: null, isAuthor: false })).toBe('not-signed-in');
  });

  it('refuses a learner: moderation is for the people who already review proofs', () => {
    expect(moderationRefusal({ actor: learner, isAuthor: false })).toBe('not-allowed');
  });

  it('refuses the row\u2019s own author, so a downvoted answer cannot be made to disappear', () => {
    expect(moderationRefusal({ actor: editor, isAuthor: true })).toBe('own-row');
  });

  it('allows an editor on someone else\u2019s row', () => {
    expect(moderationRefusal({ actor: editor, isAuthor: false })).toBeNull();
  });
});
