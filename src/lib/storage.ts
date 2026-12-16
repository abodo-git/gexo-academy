/**
 * Where a learner's proof file lives.
 *
 * One interface, one implementation. The interface exists so object storage replaces
 * local disk without touching a line of proof code; the note that matters is the one
 * on the implementation: **local disk is one machine's disk, and this must be replaced
 * before the platform serves more than one instance.**
 *
 * Nothing here decides whether a file is acceptable. The proof block's own `accept`
 * and `maxMB` decide that, before a byte reaches this module.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

export interface StoredFile {
  /** The path to store on the proof row. Opaque to callers: only this module reads it. */
  readonly path: string;
  readonly bytes: number;
  readonly mime: string;
}

export interface Storage {
  put(input: {
    readonly bytes: Uint8Array;
    readonly mime: string;
    readonly filename: string;
  }): Promise<StoredFile>;
  get(path: string): Promise<Uint8Array>;
  /** Remove one stored file. Replacing a proof must not leave the old bytes behind:
   *  a file nothing points to is a file nobody can account for, and on a real disk it
   *  is also a person's homework sitting there after they replaced it. */
  delete(path: string): Promise<void>;
}

/** Where submitted proof files live. Exported because the backup has to take this directory as well as the database:
 *  a restore that brings back proof rows and not their bytes is a queue of homework nobody can open. */
export const PROOF_STORAGE_DIR = process.env.PROOF_STORAGE_DIR ?? resolve(process.cwd(), '.dev', 'proofs');

const ROOT = PROOF_STORAGE_DIR;

/**
 * Local disk. Fine for one server and for a laptop, wrong for two of either.
 * Replace with an S3-compatible implementation before the platform runs on more than
 * one instance, and keep this file's interface unchanged when you do.
 */
class LocalDiskStorage implements Storage {
  async put(input: { bytes: Uint8Array; mime: string; filename: string }): Promise<StoredFile> {
    const safeName = input.filename.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80) || 'proof';
    const name = `${randomUUID()}-${safeName}`;
    await mkdir(ROOT, { recursive: true });
    await writeFile(join(ROOT, name), input.bytes);
    return { path: name, bytes: input.bytes.byteLength, mime: input.mime };
  }

  async delete(path: string): Promise<void> {
    if (path.includes('/') || path.includes('\\') || path.includes('..')) {
      throw new Error('not a stored proof path');
    }
    await unlink(join(ROOT, path)).catch(() => undefined);
  }

  async get(path: string): Promise<Uint8Array> {
    // A stored path is a name this module made; anything with a separator in it is not
    // one of ours, and refusing it keeps a crafted path from reading the filesystem.
    if (path.includes('/') || path.includes('\\') || path.includes('..')) {
      throw new Error('not a stored proof path');
    }
    return readFile(join(ROOT, path));
  }
}

export const storage: Storage = new LocalDiskStorage();
