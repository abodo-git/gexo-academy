/**
 * The performance budget from `04`, measured on the built app and nothing else.
 *
 * `04` asks for LCP <= 2.5s, INP <= 200ms and CLS <= 0.1 on a mid-range phone over 4G, and says to fail the build
 * when the budget is exceeded. Lighthouse cannot measure INP - it needs a real interaction - so this asserts Total
 * Blocking Time at the same 200ms: TBT is the field INP's lab proxy, and pretending a lab run measured INP would be
 * a number that reads better than it is.
 *
 * The database, the seed and one published lesson are part of the run, because a lesson page is the page the
 * JavaScript budget is about: the importer leaves lessons as drafts, so this publishes one through the same writer
 * the product uses, and measures the page a learner would actually get.
 */
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import net from 'node:net';
import { printBudgetSummary } from './lighthouse-summary.ts';

const DB_PORT = Number(process.env.PGLITE_PORT ?? 5433);
const APP_PORT = Number(process.env.LIGHTHOUSE_PORT ?? 3101);
/** CI gives the job a Postgres service; a developer's run starts its own. The difference matters: with an external
 *  database this script must not start one, and must not delete a directory nobody is using. */
const EXTERNAL_DB = Boolean(process.env.DATABASE_URL);
const DATABASE_URL = process.env.DATABASE_URL ?? `postgres://postgres:postgres@127.0.0.1:${DB_PORT}/postgres`;
const PGLITE_DIR = process.env.PGLITE_DIR ?? '.dev/pgdata-lighthouse';
const env = { ...process.env, DATABASE_URL, PGLITE_DIR };

const LESSON = 'start-01-six-tasks';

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
        if (Date.now() > deadline) reject(new Error(`nothing opened port ${port}`));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

function run(command: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env });
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

for (const port of EXTERNAL_DB ? [APP_PORT] : [DB_PORT, APP_PORT]) {
  if (await portIsOpen(port)) {
    console.error(`port ${port} is already answering: stop it, then run the budget again.`);
    process.exit(1);
  }
}

if (!EXTERNAL_DB) rmSync(PGLITE_DIR, { recursive: true, force: true });

const database = EXTERNAL_DB
  ? null
  : spawn('npx', ['tsx', 'scripts/db-server.ts'], {
      stdio: ['ignore', 'ignore', 'ignore'],
      detached: true,
      env,
    });
let app: ReturnType<typeof spawn> | null = null;

const stop = (): void => {
  for (const child of [app, database]) {
    try {
      if (child?.pid) process.kill(-child.pid, 'SIGTERM');
    } catch {
      // already gone
    }
  }
};

try {
  if (!EXTERNAL_DB) await waitForPort(DB_PORT, 40_000);
  for (const step of [
    ['npx', ['tsx', 'scripts/migrate.ts']],
    ['npx', ['tsx', 'scripts/seed.ts']],
    ['npx', ['tsx', 'scripts/import-lessons.ts', 'content/lessons']],
    ['npx', ['tsx', 'scripts/lighthouse-fixture.ts']],
  ] as const) {
    if ((await run(step[0], [...step[1]])) !== 0) throw new Error(`${step[1].join(' ')} failed`);
  }

  app = spawn('npx', ['next', 'start', '-p', String(APP_PORT)], {
    stdio: ['ignore', 'ignore', 'ignore'],
    detached: true,
    env,
  });
  await waitForPort(APP_PORT, 60_000);

  // Warm the server before anything is measured. Without this the first URL in the list pays for a cold start - the
  // home page measured 4.2s of LCP against 0.9s on the pages after it - and the budget would be asserting the
  // order of the list rather than the page.
  for (const path of ['/ar', '/ar/lessons', `/ar/lessons/${LESSON}`]) {
    try {
      await fetch(`http://127.0.0.1:${APP_PORT}${path}`);
    } catch {
      // a failed warm-up is not a reason to skip the measurement: the run will say what the page does
    }
  }

  const code = await run('npx', ['lhci', 'autorun', '--config=./lighthouserc.json']);
  // The numbers, in the log, whatever the assertions said: a budget a person has to download to read is a budget
  // that gets quoted from whatever machine the next reader has.
  const printed = printBudgetSummary('.lighthouseci');
  if (printed === 0) console.log('budget: no reports were written, so no numbers to print');
  // Back to the draft it was, whatever the assertions said: the browser suite asserts that the only lesson a visitor
  // can see is the one it publishes, and a lesson this run left published would be a second one.
  await run('npx', ['tsx', 'scripts/lighthouse-fixture.ts', '--undo']);
  stop();
  process.exit(code);
} catch (error) {
  stop();
  console.error(error);
  process.exit(1);
}
