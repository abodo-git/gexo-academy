import '../load-env.ts';
import { listEditableLessons } from '../../src/modules/content/editor.ts';
import { db } from '../../src/lib/db.ts';
import { lessonVersions } from '../../src/db/schema.ts';
const rows = await db.select({ id: lessonVersions.id, lessonId: lessonVersions.lessonId, v: lessonVersions.version }).from(lessonVersions);
console.log('version rows:', rows.length, rows.slice(0, 3));
const list = await listEditableLessons({ id: 'x', email: 'owner@sample.invalid', roles: ['owner'] });
console.log('editable:', list.map((l) => l.slug + ':' + l.versions + ':' + (l.versionTitle ?? '-')).slice(0, 8));
process.exit(0);
