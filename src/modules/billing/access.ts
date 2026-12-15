/**
 * Whether a person may read a paid lesson: the one question access asks.
 *
 * Ref 08: the entitlement is the only source of access, and an expired one must close the content
 * immediately - including anything cached. So the rule is time-aware and lives in one pure function
 * (`entitlementIsLive`) that the query uses and the unit test drives, rather than a `where active`
 * that forgets the dates.
 */
import { and, eq } from 'drizzle-orm';
import { entitlements } from '@/db/schema';
import { db } from '@/lib/db';

export interface EntitlementWindow {
  readonly active: boolean;
  readonly startsAt: Date;
  readonly endsAt: Date | null;
}

export function entitlementIsLive(window: EntitlementWindow, now: Date = new Date()): boolean {
  if (!window.active) return false;
  if (window.startsAt.getTime() > now.getTime()) return false;
  if (window.endsAt && window.endsAt.getTime() <= now.getTime()) return false;
  return true;
}

/** Does this person hold any live entitlement? One query, one rule. */
export async function hasEntitlement(userId: string): Promise<boolean> {
  const rows = await db
    .select({ active: entitlements.active, startsAt: entitlements.startsAt, endsAt: entitlements.endsAt })
    .from(entitlements)
    .where(and(eq(entitlements.userId, userId), eq(entitlements.active, true)));
  const now = new Date();
  return rows.some((row) => entitlementIsLive(row, now));
}
