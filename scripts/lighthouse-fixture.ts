/**
 * One published lesson for the budget run, and the way back to the draft it was.
 *
 * The importer writes lessons as drafts and a draft is 404 for a visitor, so a budget run without this measures a
 * not-found page and calls it a lesson. The lesson is published through `publishLesson`, the same writer the editor
 * uses, so the page under measurement is the page a learner gets.
 *
 * `--undo` puts it back. It has to: the gate's browser suite asserts that the only lesson a visitor can see is the
 * one it published itself, and a lesson left published by the budget run would be a second one. Ordering the CI
 * steps so the budget runs last is the first guard; this is the second, and it is the one that holds if the order
 * ever changes.
 */
import './load-env.ts';
import { eq } from 'drizzle-orm';
import { lessons } from '../src/db/schema.ts';
import { db } from '../src/lib/db.ts';
import { publishLesson } from '../src/modules/content/publication.ts';

const SLUG = 'start-01-six-tasks';
const OWNER = { id: 'sample-owner', email: 'owner@sample.invalid', roles: ['owner'] as const };

const rows = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.slug, SLUG)).limit(1);
const row = rows[0];
if (!row) throw new Error('the lesson the budget measures is not in the database: import the content first');

if (process.argv.includes('--undo')) {
  await db
    .update(lessons)
    .set({ status: 'draft', publishedAt: null, updatedAt: new Date() })
    .where(eq(lessons.id, row.id));
  console.log(`lighthouse fixture: lesson ${row.id} back to draft`);
  process.exit(0);
}

const result = await publishLesson({ ...OWNER, roles: [...OWNER.roles] }, row.id);
if (!result.ok && result.reason !== 'already-published') {
  throw new Error(`publishing the measured lesson failed: ${result.reason}`);
}
console.log(`lighthouse fixture: lesson ${row.id} ${result.ok ? 'published' : 'already published'}`);
process.exit(0);
