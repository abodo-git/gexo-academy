/**
 * The end-to-end gate in one command: start the database, migrate, seed, run
 * Playwright, stop the database. One script, so the gate cannot run against a
 * database nobody started, and so a failure leaves nothing behind.
 *
 * Pass Playwright arguments after `--`, e.g. `npm run test:e2e -- auth.spec.ts`.
 */
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { cpus, loadavg } from 'node:os';

const PORT = Number(process.env.PGLITE_PORT ?? 5433);
const DATABASE_URL = process.env.DATABASE_URL ?? `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`;
/** The gate's own data directory, thrown away before each run. A gate that keeps the
 *  rows its last run wrote is not idempotent: the second run starts with a learner who
 *  has already finished the lesson, and a test asserting a fresh state fails for a
 *  reason that has nothing to do with the code. The developer's .dev/pgdata is left
 *  alone, so running the gate never costs anyone their local data. */
const PGLITE_DIR = process.env.PGLITE_DIR ?? '.dev/pgdata-e2e';
/** Where the box's core count and load average land, for the gate's latency line. */
const cores = (): string => `${cpus().length} core${cpus().length === 1 ? '' : 's'}`;
const LOAD_LOG = '/tmp/e2e-load.log';
const env = { ...process.env, DATABASE_URL, PGLITE_DIR };
const extra = process.argv.slice(2);

function run(command: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

/** Is something already answering on this port? A database left by an interrupted run
 *  is not a database this gate can trust: migrations would run into it, the importer
 *  check would compare against rows nobody can see, and a test would fail for a reason
 *  that has nothing to do with the tree. Two runs of this script died that way, so the
 *  gate now refuses to start on a busy port and says which one. */
function portIsOpen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('error', () => resolve(false));
  });
}

function waitForPort(port: number, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  return new Promise((resolve, reject) => {
    const attempt = (): void => {
      const socket = net.connect({ port, host: '127.0.0.1' });
      socket.once('connect', () => {
        socket.destroy();
        resolve();
      });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() > deadline) reject(new Error(`database did not open port ${port}`));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

if (await portIsOpen(PORT)) {
  console.error(
    `port ${PORT} is already answering: a database from an interrupted run is still up. Stop it, then run the gate again.`,
  );
  process.exit(1);
}

rmSync(PGLITE_DIR, { recursive: true, force: true });
// The timing logs describe one run, so one run clears them. tests/e2e/teardown.ts reads them back
// as the gate's latency line; a cumulative file would report the box's history, not this gate.
for (const log of ['/tmp/e2e-nav.log', '/tmp/e2e-actions.log', '/tmp/e2e-magic-links.log']) {
  rmSync(log, { force: true });
}
// The box, recorded at both ends of the run: one core and a load average of four is the reading a
// reader needs beside a latency line, and it is the difference between "the app got slower" and
// "something else was using the machine".
writeFileSync(
  LOAD_LOG,
  `${cpus().length} cores, load ${loadavg()
    .map((value) => value.toFixed(2))
    .join(' ')} at start\n`,
);

const server = spawn('npx', ['tsx', 'scripts/db-server.ts'], {
  stdio: ['ignore', 'ignore', 'ignore'],
  detached: true,
  env,
});

const stop = (): void => {
  try {
    if (server.pid) process.kill(-server.pid, 'SIGTERM');
  } catch {
    // already gone
  }
};

try {
  await waitForPort(PORT, 40_000);
  const migrated = await run('npx', ['tsx', 'scripts/migrate.ts']);
  if (migrated !== 0) throw new Error('migrations failed');
  const seeded = await run('npx', ['tsx', 'scripts/seed.ts']);
  if (seeded !== 0) throw new Error('seed failed');
  // The importer writes rows, so it is checked where rows exist.
  const imported = await run('npx', ['tsx', 'scripts/import-check.ts']);
  if (imported !== 0) throw new Error('the importer check failed');
  // The lesson pages render the catalogue, so the gate has to have one.
  const lessons = await run('npx', ['tsx', 'scripts/import-lessons.ts', 'content/lessons']);
  if (lessons !== 0) throw new Error('importing content/lessons failed');
  // The publishing specs publish a lesson of their own, so no other spec counts it.
  const fixture = await run('npx', ['tsx', 'scripts/e2e-fixture.ts']);
  if (fixture !== 0) throw new Error('creating the publish fixture failed');
  const code = await run('npx', ['playwright', 'test', ...extra]);
  stop();
  process.exit(code);
} catch (error) {
  stop();
  console.error(error);
  process.exit(1);
}
