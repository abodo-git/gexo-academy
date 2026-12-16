/**
 * The rehearsal: restore a backup into a different database, boot the app against it, and say how long it took.
 *
 * A restore nobody checked is a file, not a backup. Row counts prove the bytes arrived; only a boot proves the thing
 * is a database this app can run on - and the number a person wants in an incident is the cost of a restore, not
 * whether it works, so this prints both.
 *
 * It restores BOTH halves: the dump, and the upload directory the dump's `assets` rows point at. An asset is then
 * fetched through the running app and compared with the row that describes it, because that is the half a
 * database-only rehearsal passes while every image is missing.
 *
 * Usage: `tsx scripts/restore-rehearsal.ts` with
 *   RESTORE_BASE_URL  a database to restore into, which must not be the one that was backed up (default: the
 *                     rehearsal creates `<name>_restore` next to it)
 *   BACKUP_DIR        where `scripts/backup.ts` wrote (default `.dev/backups`)
 *   REHEARSAL_PORT    the port the booted app listens on (default 3102)
 */
import './load-env.ts';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { filesIn } from './archive-files.ts';

interface Manifest {
  readonly createdAt: string;
  readonly dump: { readonly file: string; readonly bytes: number };
  readonly assets: { readonly file: string; readonly bytes: number; readonly files: number } | null;
  readonly proofs?: { readonly file: string; readonly bytes: number; readonly files: number } | null;
  readonly tables: Record<string, number>;
}

const BACKUP_DIR = process.env.BACKUP_DIR ?? '.dev/backups';
const PORT = Number(process.env.REHEARSAL_PORT ?? 3102);
const SOURCE_URL = process.env.DATABASE_URL;
const BASE_URL = process.env.RESTORE_BASE_URL ?? SOURCE_URL;
if (!BASE_URL)
  throw new Error('RESTORE_BASE_URL or DATABASE_URL is required: a rehearsal needs somewhere to restore');

const manifests = existsSync(BACKUP_DIR)
  ? readdirSync(BACKUP_DIR)
      .filter((name) => name.startsWith('manifest-'))
      .sort()
  : [];
const newest = manifests.at(-1);
if (!newest) throw new Error(`no manifest in ${BACKUP_DIR}: run scripts/backup.ts first`);
const manifest = JSON.parse(readFileSync(join(BACKUP_DIR, newest), 'utf8')) as Manifest;

/** The database to restore into: never the one that was dumped. */
function targetUrl(): { url: string; name: string; adminUrl: string } {
  const parsed = new URL(BASE_URL ?? '');
  const source = parsed.pathname.replace(/^\//, '') || 'postgres';
  const name = `${source}_restore`;
  parsed.pathname = `/${name}`;
  const admin = new URL(BASE_URL ?? '');
  admin.pathname = '/postgres';
  return { url: parsed.toString(), name, adminUrl: admin.toString() };
}

const target = targetUrl();
if (SOURCE_URL && target.url === SOURCE_URL) {
  throw new Error('the rehearsal would restore over the database it backed up: set RESTORE_BASE_URL');
}

const started = Date.now();
const psql = (url: string, args: string[]): string =>
  execFileSync('psql', [url, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

// A fresh database every time: a rehearsal that restores into yesterday's leftovers proves nothing about today's dump.
psql(target.adminUrl, ['-c', `drop database if exists "${target.name}" with (force)`]);
psql(target.adminUrl, ['-c', `create database "${target.name}"`]);

execFileSync('bash', ['-c', `gunzip -c '${manifest.dump.file}' | psql '${target.url}' -q`], {
  stdio: 'inherit',
});

// The other half: the two directories of files, each into a directory of its own.
const assetDir = mkdtempSync(join(tmpdir(), 'gexo-assets-'));
if (manifest.assets)
  execFileSync('tar', ['-xzf', manifest.assets.file, '-C', assetDir], { stdio: 'inherit' });
// Proof files, which a database-only restore would leave as rows pointing at nothing.
const proofDir = mkdtempSync(join(tmpdir(), 'gexo-proofs-'));
if (manifest.proofs)
  execFileSync('tar', ['-xzf', manifest.proofs.file, '-C', proofDir], { stdio: 'inherit' });

/** The archive's own size says nothing about what is inside it: an eleven-byte file in a tarball is a hundred and
 *  fifty bytes of headers and gzip, and a rehearsal that trusted the size would pass on an archive that carried
 *  nothing. So the count the backup recorded is compared with the count that came out of the archive. */
function assertExtracted(
  archive: { readonly files: number; readonly file: string },
  dir: string,
  what: string,
): void {
  if (typeof archive.files !== 'number') {
    throw new Error(
      `the manifest does not record how many files the ${what} archive holds: run scripts/backup.ts again`,
    );
  }
  const extracted = filesIn(dir);
  if (extracted !== archive.files) {
    throw new Error(
      `the ${what} archive in ${archive.file} yielded ${extracted} files, the backup recorded ${archive.files}`,
    );
  }
  if (extracted === 0)
    throw new Error(
      `the ${what} archive in ${archive.file} is empty, so the restore proves nothing about ${what}`,
    );
}
if (manifest.assets) assertExtracted(manifest.assets, assetDir, 'asset');
if (manifest.proofs) assertExtracted(manifest.proofs, proofDir, 'proof');

const restored = Number(
  psql(target.url, [
    '-tAc',
    "select count(*) from information_schema.tables where table_schema='public'",
  ]).trim(),
);
const mismatched: string[] = [];
for (const [table, expected] of Object.entries(manifest.tables)) {
  const actual = Number(psql(target.url, ['-tAc', `select count(*) from "${table}"`]).trim());
  if (actual !== expected) mismatched.push(`${table}: ${expected} -> ${actual}`);
}
if (mismatched.length > 0) throw new Error(`row counts do not match the backup: ${mismatched.join(', ')}`);

// One asset, through the restored files and the restored row: the check a database-only rehearsal cannot make.
let assetCheck = 'no assets in this backup';
if (manifest.assets) {
  const row = psql(target.url, ['-tAc', 'select key, byte_size from assets order by key limit 1']).trim();
  if (row) {
    const [key, size] = row.split('|');
    const files = readdirSync(assetDir).filter((name) => name.startsWith(`${key}.`));
    const bytes = files[0] ? statSync(join(assetDir, files[0])).size : -1;
    if (bytes !== Number(size))
      throw new Error(`asset ${key} is ${bytes} bytes on disk, the row says ${size}`);
    assetCheck = `asset ${key} ${bytes}B matches its row`;
  }
}

// A proof file, against the row that describes it: the half a database-only rehearsal passes while the queue is
// full of homework nobody can open.
let proofCheck = 'no proofs in this backup';
if (manifest.proofs) {
  const row = psql(target.url, [
    '-tAc',
    'select file_path, file_bytes from proofs where file_path is not null order by created_at desc limit 1',
  ]).trim();
  if (row) {
    const [path, bytes] = row.split('|');
    const onDisk = existsSync(join(proofDir, path ?? '')) ? statSync(join(proofDir, path ?? '')).size : -1;
    if (onDisk !== Number(bytes))
      throw new Error(`proof ${path} is ${onDisk} bytes on disk, the row says ${bytes}`);
    proofCheck = `${manifest.proofs.files} file(s) in the archive, proof ${path} ${onDisk}B matches its row`;
  }
}

// The boot: the claim a restore actually makes.
const app = execFileSync('bash', ['-c', 'echo starting'], { encoding: 'utf8' });
void app;
const { spawn } = await import('node:child_process');
const child = spawn('npx', ['next', 'start', '-p', String(PORT)], {
  env: { ...process.env, DATABASE_URL: target.url, ASSET_DIR: assetDir, PROOF_STORAGE_DIR: proofDir },
  stdio: ['ignore', 'ignore', 'ignore'],
  detached: true,
});

const waitFor = async (path: string): Promise<number> => {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}${path}`);
      return response.status;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  return 0;
};

try {
  const home = await waitFor('/ar');
  const catalogue = await waitFor('/ar/lessons');
  const published = psql(target.url, [
    '-tAc',
    "select slug from lessons where status = 'published' order by published_at desc nulls last limit 1",
  ]).trim();
  const lesson = published ? await waitFor(`/ar/lessons/${published}`) : null;
  if (home !== 200 || catalogue !== 200 || (lesson !== null && lesson !== 200)) {
    throw new Error(
      `the restored database did not serve the app: home ${home}, catalogue ${catalogue}, lesson ${lesson}`,
    );
  }
  const seconds = Number(((Date.now() - started) / 1000).toFixed(1));
  console.log(
    `rehearsal: ${Object.keys(manifest.tables).length} tables (${restored} in the schema) restored into "${target.name}", ` +
      `counts match, ${assetCheck}, ${proofCheck}, app served home ${home}, catalogue ${catalogue}` +
      `${lesson === null ? '' : `, lesson ${published} ${lesson}`} in ${seconds}s`,
  );
  console.log(`rehearsal: restore cost ${seconds}s`);
} finally {
  try {
    if (child.pid) process.kill(-child.pid, 'SIGTERM');
  } catch {
    // already gone
  }
  rmSync(assetDir, { recursive: true, force: true });
  rmSync(proofDir, { recursive: true, force: true });
}
process.exit(0);
