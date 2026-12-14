/**
 * A row in `lessons` is either a lesson or the chapter's challenge.
 *
 * The challenge lives in the same table on purpose: the same importer, the same versions,
 * the same proof, the same review queue, the same completion rule. The cost of that
 * choice is that every reader of the table now has to say which of the two it wants, and
 * a reader that says nothing would list a challenge as a fifth lesson.
 *
 * So the choice is a function call, not a comment: every query that reads `lessons`
 * passes `lessonsOnly()` or `withChallenges()`, and `tests/unit/lesson-kind.test.ts`
 * fails on a file that reads the table without one. A new reader that forgets is a red
 * test, not a wrong catalogue a month later.
 */
import { eq, sql } from 'drizzle-orm';
import { lessons } from '@/db/schema';

/** What a catalogue, a count, a resume list or a skill map wants: the lessons. */
export function lessonsOnly() {
  return eq(lessons.kind, 'lesson');
}

/** What a screen that must be able to open a challenge wants: everything. */
export function withChallenges() {
  return sql`true`;
}
