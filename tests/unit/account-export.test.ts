/** The export file's name and its own description: the two things that make an old file readable later. */
import { describe, expect, it } from 'vitest';
import { EXPORT_VERSION, exportFileName } from '@/modules/users/export';

describe('an export file', () => {
  it('names the day it was taken, so two downloads do not overwrite each other', () => {
    expect(exportFileName(new Date('2026-12-15T21:00:00Z'))).toBe('gexo-academy-2026-12-15.json');
  });

  it('carries a version, so a file from today is not read as a file from next year', () => {
    expect(EXPORT_VERSION).toBe(1);
  });
});
