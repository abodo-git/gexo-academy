/**
 * The catalogue service. Phase 0 ships the shape and the permission check; the
 * tracks, chapters and lessons tables arrive in phase 1. Until they exist the
 * published catalogue is genuinely empty, and the home page says so in its empty
 * state rather than inventing a course.
 */
import { type Actor, can } from '@/lib/policy';

export interface TrackSummary {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly lessonCount: number;
}

export async function listPublishedTracks(actor: Actor | null): Promise<readonly TrackSummary[]> {
  if (!can(actor, 'catalog:read')) return [];
  return [];
}
