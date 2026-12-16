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
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sql } from 'drizzle-orm';
import { db } from '../src/lib/db.ts';
import { PROOF_STORAGE_DIR } from '../src/lib/storage.ts';
import { ASSET_DIR } from '../src/modules/assets/store.ts';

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
execFileSync(
  'bash',
  ['-c', `pg_dump --no-owner --no-privileges '${DATABASE_URL}' | gzip -9 > '${dumpFile}'`],
  {
    stdio: 'inherit',
  },
);

function archive(dir: string, name: string): string | null {
  if (!existsSync(dir) || readdirSync(dir).length === 0) return null;
  const file = join(BACKUP_DIR, `${name}-${stamp}.tar.gz`);
  execFileSync('tar', ['-czf', file, '-C', dir, '.'], { stdio: 'inherit' });
  return file;
}

const assetsFile = archive(ASSET_DIR, 'assets');
const proofsFile = archive(PROOF_STORAGE_DIR, 'proofs');

const manifest = {
  createdAt: new Date().toISOString(),
  database: DATABASE_URL.replace(/\/\/[^@]*@/, '//***@'),
  assetDir: ASSET_DIR,
  dump: { file: dumpFile, bytes: statSync(dumpFile).size },
  assets: assetsFile ? { file: assetsFile, bytes: statSync(assetsFile).size } : null,
  proofs: proofsFile ? { file: proofsFile, bytes: statSync(proofsFile).size } : null,
  tables: counts,
  seconds: Number(((Date.now() - started) / 1000).toFixed(1)),
};
const manifestFile = join(BACKUP_DIR, `manifest-${stamp}.json`);
writeFileSync(manifestFile, `${JSON.stringify(manifest, null, 2)}\n`);

console.log(
  `backup: ${dumpFile} (${(manifest.dump.bytes / 1024).toFixed(0)}KB), ` +
    `${assetsFile ? `${assetsFile} (${((manifest.assets?.bytes ?? 0) / 1024).toFixed(0)}KB)` : 'no assets on disk'}, ` +
    `${proofsFile ? `${proofsFile} (${((manifest.proofs?.bytes ?? 0) / 1024).toFixed(0)}KB)` : 'no proofs on disk'}, ` +
    `${Object.keys(counts).length} tables, ${Object.values(counts).reduce((a, b) => a + b, 0)} rows, ` +
    `${manifest.seconds}s`,
);
console.log(`backup: manifest ${manifestFile}`);
process.exit(0);
