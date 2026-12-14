/**
 * The measurement behind the publication fix, kept so it can be repeated.
 *
 * Run against the e2e database (PGLITE_DIR=.dev/pgdata-e2e) after a gate run:
 * it takes an unpublished lesson, gives it `status = 'archived'` and a `publishedAt`,
 * then reads the page and the track badge through the same service the app uses.
 * Before the fix it printed "SHOWN" beside a badge of zero, which is the lie. It puts
 * the row back to `draft` before exiting, so running it twice measures the same thing.
 */
import '../load-env.ts';
import { eq } from 'drizzle-orm';
import { lessons } from '../../src/db/schema.ts';
import { db } from '../../src/lib/db.ts';
import { getLessonForReading, listPublishedTracks } from '../../src/modules/catalog/service.ts';

const all = await db
  .select({ slug: lessons.slug, status: lessons.status, publishedAt: lessons.publishedAt })
  .from(lessons);
console.log('lessons in this database:', all.length, JSON.stringify(all.slice(0, 4)));
const target = all.find((row) => row.publishedAt === null);
if (!target) {
  console.log('no unpublished lesson to probe with');
  process.exit(0);
}
const before = await getLessonForReading(null, target.slug);
console.log('anonymous read of a draft:', before ? 'SHOWN' : 'refused');

// The lie: publication is decided by two different things in two different places.
await db
  .update(lessons)
  .set({ status: 'archived', publishedAt: new Date() })
  .where(eq(lessons.slug, target.slug));
const after = await getLessonForReading(null, target.slug);
const badge = (await listPublishedTracks(null)).map((t) => `${t.slug}=${t.lessonCount}`).join(', ');
console.log('anonymous read of an ARCHIVED lesson that has publishedAt:', after ? 'SHOWN' : 'refused');
console.log('track badge counts (published status + publishedAt):', badge);
await db.update(lessons).set({ status: 'draft', publishedAt: null }).where(eq(lessons.slug, target.slug));
process.exit(0);
