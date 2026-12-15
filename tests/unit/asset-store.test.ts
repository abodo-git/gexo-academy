import { describe, expect, it } from 'vitest';
import { safeKey } from '@/modules/assets/store';

/** The key is the only thing a lesson names, and the only thing that becomes a file path. */
describe('safeKey', () => {
  it('accepts the shape a block may name', () => {
    expect(safeKey('lesson-cover')).toBe('lesson-cover');
    expect(safeKey('a1')).toBe('a1');
  });

  it('refuses anything that could leave the directory', () => {
    for (const bad of ['../secret', 'a/b', './a', 'a..b', '/etc/passwd', 'a b', 'A-B', '-a', 'a-']) {
      expect(safeKey(bad), bad).toBeNull();
    }
  });

  it('refuses a key long enough to be a path', () => {
    expect(safeKey('a'.repeat(61))).toBeNull();
  });
});
