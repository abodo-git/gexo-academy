/**
 * The importer against a real database, twice.
 *
 * The unit tests prove the plan; this proves the writing. It runs inside the
 * end-to-end gate, after migrations and seed, because "the importer works" is a
 * claim about rows, and a claim about rows needs a database.
 */
import './load-env.ts';
import { readFileSync } from 'node:fs';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { lintLesson } from '../src/content/lmd/lint.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const FILE = 'tests/fixtures/lessons/lesson-one.md';
const source = readFileSync(FILE, 'utf8');

const problems: string[] = [];

const lint = lintLesson(source).filter((issue) => issue.severity === 'error');
if (lint.length > 0) problems.push('fixture does not lint: ' + lint.map((issue) => issue.code).join(', '));

const built = buildLesson(source);
if (!built.frontmatter || !built.lesson) problems.push('fixture does not build into a lesson');

if (problems.length === 0 && built.frontmatter && built.lesson) {
  const first = await importLesson(built.frontmatter, built.lesson);
  const firstIds = first.plan.content.do.steps.map((step) => step.id);
  if (firstIds.some((id) => !id)) problems.push('a step came back without an id');

  const second = await importLesson(built.frontmatter, built.lesson);
  const secondIds = second.plan.content.do.steps.map((step) => step.id);

  if (second.wrote) problems.push('the second import wrote a version; importing twice must change nothing');
  if (second.version !== first.version) problems.push('the second import changed the version number');
  if (JSON.stringify(secondIds) !== JSON.stringify(firstIds)) {
    problems.push(
      'the second import renumbered a step: ' + firstIds.join(',') + ' -> ' + secondIds.join(','),
    );
  }
  if (second.lessonId !== first.lessonId) problems.push('the second import created a second lesson row');
  console.log('import check: ' + firstIds.length + ' steps, ids stable across two imports');
}

// The order rule must fire through the importer, not only in a unit test: a challenge is
// the chapter's last item, and a lesson that lands after it is refused where it is written.
{
  const challenge = readFileSync('tests/fixtures/lessons/challenge-task.md', 'utf8');
  const late = readFileSync('tests/fixtures/lessons/lesson-after-challenge.md', 'utf8');
  const challengeBuilt = buildLesson(challenge);
  const lateBuilt = buildLesson(late);
  if (!challengeBuilt.frontmatter || !challengeBuilt.lesson || !lateBuilt.frontmatter || !lateBuilt.lesson) {
    problems.push('the order fixtures do not build');
  } else {
    await importLesson(challengeBuilt.frontmatter, challengeBuilt.lesson);
    let refused = false;
    try {
      await importLesson(lateBuilt.frontmatter, lateBuilt.lesson);
    } catch (error) {
      refused = String(error).includes('must be the last item');
    }
    if (!refused) problems.push('a lesson imported after a challenge, and nothing refused it');
    else console.log('import check: a lesson after a challenge is refused');
  }
}

// The check proves the write path; it is not content. Leaving its rows behind put a
// fixture lesson called «نظّم ملفاتك» in the catalogue under a track called «tools»,
// which is exactly the kind of thing a person sees and cannot explain.
if (built.frontmatter) {
  const { eq, inArray } = await import('drizzle-orm');
  const schema = await import('../src/db/schema.ts');
  const { db } = await import('../src/lib/db.ts');
  const slugs = ['sample-lesson-one', 'order-check-challenge', 'order-check-late-lesson'];
  const found = await db
    .select({ id: schema.lessons.id })
    .from(schema.lessons)
    .where(inArray(schema.lessons.slug, slugs));
  for (const row of found) {
    await db.delete(schema.lessonVersions).where(eq(schema.lessonVersions.lessonId, row.id));
    await db.delete(schema.lessonSkills).where(eq(schema.lessonSkills.lessonId, row.id));
    await db.delete(schema.lessons).where(eq(schema.lessons.id, row.id));
  }
  await db.delete(schema.skills).where(eq(schema.skills.slug, built.frontmatter.skills[0] ?? ''));
  const chapters = await db
    .select({ id: schema.chapters.id })
    .from(schema.chapters)
    .where(eq(schema.chapters.slug, built.frontmatter.chapter));
  for (const chapter of chapters) {
    const remaining = await db
      .select({ id: schema.lessons.id })
      .from(schema.lessons)
      .where(eq(schema.lessons.chapterId, chapter.id));
    if (remaining.length === 0) await db.delete(schema.chapters).where(eq(schema.chapters.id, chapter.id));
  }
  const tracks = await db
    .select({ id: schema.tracks.id })
    .from(schema.tracks)
    .where(eq(schema.tracks.slug, built.frontmatter.track));
  for (const track of tracks) {
    const remaining = await db
      .select({ id: schema.chapters.id })
      .from(schema.chapters)
      .where(eq(schema.chapters.trackId, track.id));
    if (remaining.length === 0) await db.delete(schema.tracks).where(eq(schema.tracks.id, track.id));
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error('FAILED  ' + problem);
  process.exit(1);
}

console.log('import check ok');
process.exit(0);
