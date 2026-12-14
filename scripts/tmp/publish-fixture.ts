import '../load-env.ts';
import { eq } from 'drizzle-orm';
import { lessons } from '../../src/db/schema.ts';
import { db } from '../../src/lib/db.ts';
import { publishLesson } from '../../src/modules/content/publication.ts';
const row = (await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.slug, 'zz-publish-fixture')))[0];
const out = await publishLesson({ id: 'x', email: 'owner@sample.invalid', roles: ['owner'] }, row!.id);
console.log('publish result:', out);
process.exit(0);
