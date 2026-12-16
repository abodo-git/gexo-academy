/**
 * What a backup carried, and how to say its size out loud.
 *
 * A tarball's own byte count is not a description of its contents: an archive holding one eleven-byte file is about a
 * hundred and fifty bytes of tar headers and gzip, and printing that as `0KB` reads exactly like an archive that
 * carried nothing. A log line that cannot tell those two apart is the shape of a check that passes for the wrong
 * reason, so the count of files travels beside the size and the size is printed in a unit that cannot round a real
 * file away.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Every regular file under `dir`, at any depth. A directory holding only empty subdirectories counts zero. */
export function filesIn(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) total += filesIn(join(dir, entry.name));
    else if (entry.isFile()) total += 1;
  }
  return total;
}

/** A size a person can read: bytes below a kilobyte, so a small archive is never printed as `0KB`. */
export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}
