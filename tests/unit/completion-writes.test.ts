import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { completionWritesOutsideSync } from '@/modules/lessons/completion-writes';

/** The completion column has one writer. This proves the guard works, then holds the
 *  source to it. */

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

describe('the completion column', () => {
  it('catches a write from a file that is not the one writer', () => {
    const invented = [
      { path: 'src/somewhere/else.ts', text: 'db.update(progress).set({ state: "completed" })' },
      { path: 'src/somewhere/else.ts', text: 'db.insert(progress).values({ completedAt: null })' },
    ];
    expect(completionWritesOutsideSync(invented)).toHaveLength(2);
  });

  it('catches the same write spelled as SQL', () => {
    const invented = [
      { path: 'src/somewhere/else.ts', text: 'db.execute("UPDATE progress SET state = completed")' },
      { path: 'src/somewhere/else.ts', text: 'db.execute("INSERT INTO progress (state) VALUES ($1)")' },
    ];
    expect(completionWritesOutsideSync(invented)).toHaveLength(2);
  });

  it('allows the one writer, and a read', () => {
    const fine = [
      { path: 'src/modules/lessons/proofs.ts', text: 'db.update(progress).set({ state: "completed" })' },
      { path: 'src/somewhere/read.ts', text: 'db.select({ state: progress.state }).from(progress)' },
    ];
    expect(completionWritesOutsideSync(fine)).toEqual([]);
  });

  it('finds no second writer in the source', () => {
    const files = sources('src').map((file) => ({
      path: file.path.replace(/^.*?src\//, 'src/'),
      text: file.text,
    }));
    expect(completionWritesOutsideSync(files)).toEqual([]);
  });
});
