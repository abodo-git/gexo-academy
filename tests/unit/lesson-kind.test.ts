import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every file that reads the `lessons` table says which kind it wants.
 *
 *  A challenge is a row in the same table - one importer, one proof path, one review
 *  queue. The price is that a reader which says nothing lists a challenge as a lesson.
 *  This is the list of readers that have declared their stance, and the check that no
 *  reader is missing from it. */

const DECLARED = [
  'src/modules/catalog/service.ts',
  'src/modules/lessons/progress.ts',
  'src/modules/lessons/import.ts',
  'src/modules/lessons/proofs.ts',
  'src/modules/content/publication.ts',
  'src/modules/content/editor.ts',
  'src/modules/lessons/quiz.ts',
  'src/modules/assessment/bank.ts',
  'src/modules/assets/store.ts',
  // Reads lessons to name the one a stuck step belongs to, in the where-people-got-stuck report.
  'src/modules/community/ratings.ts',
  // Search lists what a reader may open, so it asks for lessons and never a chapter's challenge.
  'src/modules/catalog/search.ts',
  // A certificate is issued off the track's challenges, so this one reads the table knowing both kinds exist.
  'src/modules/certificates/service.ts',
];

function sources(dir: string): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) found.push(...sources(full));
    else if (entry.endsWith('.ts') || entry.endsWith('.tsx')) {
      found.push({ path: full.replace(/\\/g, '/'), text: readFileSync(full, 'utf8') });
    }
  }
  return found;
}

function readersOfLessons(files: readonly { path: string; text: string }[]): string[] {
  return files
    .filter((file) =>
      /\.from\(\s*lessons\s*\)|\.innerJoin\(\s*lessons\b|\.leftJoin\(\s*lessons\b/.test(file.text),
    )
    .map((file) => file.path.replace(/^.*?src\//, 'src/'))
    .filter((path) => !path.startsWith('src/db/'));
}

describe('who reads the lessons table', () => {
  it('lists every reader, so none is missing from the declaration', () => {
    const files = sources('src').map((file) => ({
      path: file.path.replace(/^.*?src\//, 'src/'),
      text: file.text,
    }));
    const readers = readersOfLessons(files);
    expect(readers.length).toBeGreaterThan(0);
    for (const reader of readers) expect(DECLARED).toContain(reader);
  });

  it('requires each declared reader to name the kind it wants', () => {
    const files = sources('src');
    for (const path of DECLARED) {
      const file = files.find((candidate) => candidate.path.endsWith(path.replace(/^src\//, '')));
      expect(file, path).toBeDefined();
      // The importer writes the row and the proof code reads one row by id it was handed;
      // both are exempt with a reason, not by omission.
      const exempt = path.endsWith('import.ts') || path.endsWith('proofs.ts');
      const declares = /lessonsOnly\(|withChallenges\(/.test(file?.text ?? '');
      expect(declares || exempt, `${path} must call lessonsOnly() or withChallenges()`).toBe(true);
    }
  });
});
