import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KEPT_REVISIONS, revisionReadsOutsideTheEditor, type SourceFile } from '@/modules/content/revisions';

function sourceFiles(dir = 'src'): SourceFile[] {
  const out: SourceFile[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path));
    else if (path.endsWith('.ts') || path.endsWith('.tsx'))
      out.push({ path, text: readFileSync(path, 'utf8') });
  }
  return out;
}

describe('the revisions table has one reader', () => {
  it('catches a reader it did not know about', () => {
    const invented: SourceFile[] = [
      {
        path: 'src/modules/catalog/count.ts',
        text: 'const rows = await db.select().from(lessonDraftRevisions);',
      },
    ];
    expect(revisionReadsOutsideTheEditor(invented)).toEqual(['src/modules/catalog/count.ts']);
  });

  it('catches the table named by its SQL name too', () => {
    const invented: SourceFile[] = [
      { path: 'src/modules/search/find.ts', text: 'sql`select 1 from lesson_draft_revisions`' },
    ];
    expect(revisionReadsOutsideTheEditor(invented)).toEqual(['src/modules/search/find.ts']);
  });

  it('finds no second reader in the real tree', () => {
    // The learner page, the catalogue counts and the search never name this table: the editor
    // reaches it through `listRevisions`, and the writer owns it.
    expect(revisionReadsOutsideTheEditor(sourceFiles())).toEqual([]);
  });

  it('keeps ten saves', () => {
    expect(KEPT_REVISIONS).toBe(10);
  });
});
