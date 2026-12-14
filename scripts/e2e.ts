/**
 * The end-to-end gate in one command: start the database, migrate, seed, run
 * Playwright, stop the database. One script, so the gate cannot run against a
 * database nobody started, and so a failure leaves nothing behind.
 *
 * Pass Playwright arguments after `--`, e.g. `npm run test:e2e -- auth.spec.ts`.
 */
import { spawn } from 'node:child_process';
import net from 'node:net';

const PORT = Number(process.env.PGLITE_PORT ?? 5433);
const DATABASE_URL = process.env.DATABASE_URL ?? `postgres://postgres:postgres@127.0.0.1:${PORT}/postgres`;
const env = { ...process.env, DATABASE_URL };
const extra = process.argv.slice(2);

function run(command: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env });
    child.on('exit', (code) => resolve(code ?? 1));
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
  const code = await run('npx', ['playwright', 'test', ...extra]);
  stop();
  process.exit(code);
} catch (error) {
  stop();
  console.error(error);
  process.exit(1);
}
