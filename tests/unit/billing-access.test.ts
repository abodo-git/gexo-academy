/** When an entitlement counts: active, started, and not ended. Ref 08 closes content the moment an
 *  entitlement expires, so the dates are part of the rule, not a detail of the query. */
import { describe, expect, it } from 'vitest';
import { entitlementIsLive } from '@/modules/billing/access';

const now = new Date('2026-12-15T12:00:00.000Z');

describe('an entitlement', () => {
  it('counts while it is active and inside its window', () => {
    expect(
      entitlementIsLive({ active: true, startsAt: new Date('2026-12-01T00:00:00Z'), endsAt: null }, now),
    ).toBe(true);
    expect(
      entitlementIsLive(
        {
          active: true,
          startsAt: new Date('2026-12-01T00:00:00Z'),
          endsAt: new Date('2027-01-01T00:00:00Z'),
        },
        now,
      ),
    ).toBe(true);
  });

  it('stops counting the moment it ends', () => {
    expect(
      entitlementIsLive(
        {
          active: true,
          startsAt: new Date('2026-11-01T00:00:00Z'),
          endsAt: new Date('2026-12-15T12:00:00Z'),
        },
        now,
      ),
    ).toBe(false);
  });

  it('does not count before it starts', () => {
    expect(
      entitlementIsLive({ active: true, startsAt: new Date('2026-12-20T00:00:00Z'), endsAt: null }, now),
    ).toBe(false);
  });

  it('does not count when it is switched off, whatever the dates say', () => {
    expect(
      entitlementIsLive({ active: false, startsAt: new Date('2026-01-01T00:00:00Z'), endsAt: null }, now),
    ).toBe(false);
  });
});
