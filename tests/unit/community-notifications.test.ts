/** Who hears about an accepted answer. Every way of getting this wrong is silent: a notification to
 *  yourself, or one addressed to nobody, is a row a reader has to filter forever. */
import { describe, expect, it } from 'vitest';
import { notificationDraft } from '@/modules/community/notifications';

describe('a notification', () => {
  it('goes to the other person', () => {
    expect(notificationDraft({ actorId: 'asker', recipientId: 'answerer', kind: 'answer-accepted' })).toEqual(
      {
        userId: 'answerer',
        actorId: 'asker',
        kind: 'answer-accepted',
      },
    );
  });

  it('is not written for the person who acted', () => {
    expect(notificationDraft({ actorId: 'same', recipientId: 'same', kind: 'answer-accepted' })).toBeNull();
  });

  it('is not written for nobody', () => {
    expect(notificationDraft({ actorId: null, recipientId: 'answerer', kind: 'answer-accepted' })).toBeNull();
    expect(notificationDraft({ actorId: 'asker', recipientId: null, kind: 'answer-accepted' })).toBeNull();
    expect(notificationDraft({ actorId: '', recipientId: '', kind: 'answer-accepted' })).toBeNull();
  });
});
