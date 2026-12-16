/** One published lesson, so the budget run has a lesson page to measure.
 *
 *  The importer writes lessons as drafts and a draft is 404 for a visitor, so a budget run without this measures a
 *  not-found page and calls it a lesson. The lesson is published through `publishLesson`, the same writer the
 *  editor uses, so the page under measurement is the page a learner gets.
 */
import './load-env.ts';
import { eq } from 'drizzle-orm';
import { lessons } from '../src/db/schema.ts';
import { db } from '../src/lib/db.ts';
import { publishLesson } from '../src/modules/content/publication.ts';

const OWNER = { id: 'sample-owner', email: 'owner@sample.invalid', roles: ['owner'] as const };

const rows = await db
  .select({ id: lessons.id })
  .from(lessons)
  .where(eq(lessons.slug, 'start-01-six-tasks'))
  .limit(1);

const row = rows[0];
if (!row) throw new Error('the lesson the budget measures is not in the database: import the content first');

const result = await publishLesson({ ...OWNER, roles: [...OWNER.roles] }, row.id);
if (!result.ok && result.reason !== 'already-published') {
  throw new Error(`publishing the measured lesson failed: ${result.reason}`);
}
console.log(`lighthouse fixture: lesson ${row.id} ${result.ok ? 'published' : 'already published'}`);
process.exit(0);
