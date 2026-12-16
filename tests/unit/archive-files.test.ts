import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesIn, size } from '../../scripts/archive-files';

/** The two things a backup says about a file directory, and the reason each exists.
 *
 *  `filesIn` is what stops an archive that carried nothing from being described by its size: a tarball of one
 *  eleven-byte file is about a hundred and fifty bytes, which printed as kilobytes reads `0KB` - the same line as a
 *  backup that took no files at all. `size` is what stops the printing from making that mistake.
 */
describe('what a backup carried', () => {
  it('counts files at any depth, and nothing else', () => {
    const root = mkdtempSync(join(tmpdir(), 'archive-files-'));
    writeFileSync(join(root, 'one.txt'), 'one');
    mkdirSync(join(root, 'nested'));
    writeFileSync(join(root, 'nested', 'two.txt'), 'two');
    mkdirSync(join(root, 'empty'));
    expect(filesIn(root)).toBe(2);
  });

  it('counts an empty directory as zero, so the caller can say so instead of archiving it', () => {
    const root = mkdtempSync(join(tmpdir(), 'archive-files-empty-'));
    mkdirSync(join(root, 'empty'));
    expect(filesIn(root)).toBe(0);
  });

  it('prints a small archive in bytes rather than rounding it to 0KB', () => {
    expect(size(159)).toBe('159B');
    expect(size(0)).toBe('0B');
    expect(size(1024)).toBe('1KB');
    expect(size(27 * 1024)).toBe('27KB');
    expect(size(3 * 1024 * 1024)).toBe('3.0MB');
  });
});
