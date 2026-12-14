import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isPublished,
  publicationWritesOutsideTheWriter,
  type SourceFile,
} from '@/modules/content/publication';

describe('isPublished', () => {
  it('is true only when the status and the date agree', () => {
    expect(isPublished({ status: 'published', publishedAt: new Date() })).toBe(true);
    // The measured lie: archived, still carrying the date, still shown to a visitor.
    expect(isPublished({ status: 'archived', publishedAt: new Date() })).toBe(false);
    expect(isPublished({ status: 'published', publishedAt: null })).toBe(false);
    expect(isPublished({ status: 'draft', publishedAt: null })).toBe(false);
    expect(isPublished({ status: 'in_review', publishedAt: new Date() })).toBe(false);
  });
});

function sourceFiles(dir = 'src'): SourceFile[] {
  const out: SourceFile[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      out.push(...sourceFiles(path));
    } else if (path.endsWith('.ts') || path.endsWith('.tsx')) {
      out.push({ path, text: readFileSync(path, 'utf8') });
    }
  }
  return out;
}

describe('the guard on the publication columns', () => {
  it('catches a second writer it did not know about', () => {
    const invented: SourceFile[] = [
      {
        path: 'src/modules/somewhere/new.ts',
        text: 'await db.update(lessons).set({ publishedAt: new Date() });',
      },
    ];
    expect(publicationWritesOutsideTheWriter(invented)).toHaveLength(1);
  });

  it('lets the writer and the draft-creating importer through', () => {
    expect(
      publicationWritesOutsideTheWriter([
        {
          path: 'src/modules/content/publication.ts',
          text: 'set({ status: "published", publishedAt: new Date() })',
        },
        { path: 'src/modules/lessons/import.ts', text: 'values({ status: "draft" })' },
      ]),
    ).toEqual([]);
  });

  it('finds no second writer in the real source', () => {
    expect(publicationWritesOutsideTheWriter(sourceFiles())).toEqual([]);
  });
});
