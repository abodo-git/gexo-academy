/**
 * One backup, both halves: the database and the uploaded files.
 *
 * The database alone is not a backup of this app. Uploaded images live on disk (`ASSET_DIR`, see
 * `src/modules/assets/store.ts`) and the database keeps only a row describing each one - so a database-only restore
 * brings back a catalogue of pictures that are not there, and it looks successful the whole way.
 *
 * There are **two** such directories, not one: uploaded lesson images live in `ASSET_DIR` and submitted proofs live in
 * `PROOF_STORAGE_DIR` (`src/lib/storage.ts`). A backup that took only the first would restore a queue of proofs whose
 * files are gone - the same failure as the database half, one directory further along.
 *
 * What it writes, into `BACKUP_DIR` (default `.dev/backups`):
 *   db-<stamp>.sql.gz      pg_dump, plain SQL, owner and privileges stripped so it restores anywhere
 *   assets-<stamp>.tar.gz  the upload directory, when there is one
 *   proofs-<stamp>.tar.gz  the proof directory, when there is one
 *   manifest-<stamp>.json  per-table row counts and the file sizes, so a restore can prove what it got
 *
 * The manifest is the part that makes a restore checkable: `scripts/restore-rehearsal.ts` compares against it.
 */
import './load-env.ts';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../src/lib/db.ts';
import { PROOF_STORAGE_DIR } from '../src/lib/storage.ts';
import { ASSET_DIR } from '../src/modules/assets/store.ts';
import { filesIn, size } from './archive-files.ts';

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error('DATABASE_URL is required: a backup needs a database to read');

const BACKUP_DIR = process.env.BACKUP_DIR ?? '.dev/backups';
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
mkdirSync(BACKUP_DIR, { recursive: true });

const started = Date.now();

/** Every table in the public schema, with its row count. A table with no rows is still a fact worth recording. */
async function tableCounts(): Promise<Record<string, number>> {
  const tables = await db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`,
  );
  const counts: Record<string, number> = {};
  for (const row of tables as unknown as { table_name: string }[]) {
    const counted = await db.execute<{ count: string }>(
      sql.raw(`select count(*)::text as count from "${row.table_name}"`),
    );
    counts[row.table_name] = Number((counted as unknown as { count: string }[])[0]?.count ?? 0);
  }
  return counts;
}

const counts = await tableCounts();

const dumpFile = join(BACKUP_DIR, `db-${stamp}.sql.gz`);
// --no-owner and --no-privileges: a restore into a fresh database with a different role must not fail on grants that
// belong to the machine the dump came from.
//
// `pipefail` is load-bearing. Without it the exit status of this pipeline is gzip's, and gzip succeeds on an empty
// input: a pg_dump that could not reach the database produced a 20-byte dump and the script called it a backup. Found
// by running this runbook against a database pg_dump could not read - the manifest was honest about the size and the
// exit code was not.
try {
  execFileSync(
    'bash',
    ['-c', `set -o pipefail; pg_dump --no-owner --no-privileges '${DATABASE_URL}' | gzip -9 > '${dumpFile}'`],
    { stdio: 'inherit' },
  );
} catch {
  // The half-written file is not a backup and must not be left where somebody's script would find it.
  rmSync(dumpFile, { force: true });
  throw new Error(
    `pg_dump could not read DATABASE_URL, so no backup was written: the embedded Postgres shim cannot serve ` +
      `pg_dump, so a rehearsal on it needs a real Postgres. Nothing in ${BACKUP_DIR} was recorded as a backup`,
  );
}

/** A dump that a restore could not use is not a backup, whatever the exit code said. Two questions: does it gunzip,
 *  and does it contain a schema. An empty database still dumps `CREATE TABLE` statements, so their absence means the
 *  dump is not a database at all. */
function assertUsableDump(file: string): void {
  const sql = execFileSync('bash', ['-c', `gunzip -c '${file}'`], {
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  if (!sql.includes('CREATE TABLE') && !sql.includes('COPY ')) {
    rmSync(file, { force: true });
    throw new Error(
      `the dump in ${file} contains no schema, so it is not a backup: check that pg_dump can read DATABASE_URL ` +
        '(the embedded Postgres shim cannot serve pg_dump; use a real Postgres)',
    );
  }
}
assertUsableDump(dumpFile);

interface Archive {
  readonly file: string;
  readonly bytes: number;
  /** How many files are inside, so "0KB" can never be the only thing said about an archive. */
  readonly files: number;
}

function archive(dir: string, name: string): Archive | null {
  if (!existsSync(dir)) return null;
  const files = filesIn(dir);
  if (files === 0) return null;
  const file = join(BACKUP_DIR, `${name}-${stamp}.tar.gz`);
  execFileSync('tar', ['-czf', file, '-C', dir, '.'], { stdio: 'inherit' });
  return { file, bytes: statSync(file).size, files };
}

const assetsFile = archive(ASSET_DIR, 'assets');
const proofsFile = archive(PROOF_STORAGE_DIR, 'proofs');

const manifest = {
  createdAt: new Date().toISOString(),
  database: DATABASE_URL.replace(/\/\/[^@]*@/, '//***@'),
  assetDir: ASSET_DIR,
  dump: { file: dumpFile, bytes: statSync(dumpFile).size },
  assets: assetsFile,
  proofs: proofsFile,
  tables: counts,
  seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
};
const manifestFile = join(BACKUP_DIR, `manifest-${stamp}.json`);
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

const describeArchive = (archive: Archive | null, empty: string): string =>
  archive ? `${archive.file} (${size(archive.bytes)}, ${archive.files} files)` : empty;

console.log(
  `backup: ${dumpFile} (${size(manifest.dump.bytes)}), ` +
    `${describeArchive(assetsFile, 'no assets on disk')}, ` +
    `${describeArchive(proofsFile, 'no proofs on disk')}, ` +
    `${Object.keys(counts).length} tables, ${Object.values(counts).reduce((a, b) => a + b, 0)} rows, ` +
    `${manifest.seconds}s`,
);
console.log(`backup: manifest ${manifestFile}`);
process.exit(0);
