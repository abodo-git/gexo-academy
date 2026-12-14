/**
 * Wait for the development database to accept connections, with a bounded retry.
 * No fixed sleeps: a slow machine waits, a broken one fails with a line a person
 * can act on. ASCII output only.
 *
 * Exit codes: 0 open, 1 timed out, 2 not open (--check only).
 */
import net from 'node:net';

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const timeoutIndex = args.indexOf('--timeout');
const timeoutSeconds = timeoutIndex >= 0 ? Number(args[timeoutIndex + 1] ?? 60) : 60;
const port = Number(process.env.PGLITE_PORT ?? 5433);

function probe() {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: '127.0.0.1' });
    const done = (open) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(1500);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

if (checkOnly) {
  const open = await probe();
  if (!open) console.log('db: port ' + port + ' is not open');
  process.exit(open ? 0 : 2);
}

const deadline = Date.now() + timeoutSeconds * 1000;
let attempts = 0;
while (Date.now() < deadline) {
  if (await probe()) {
    console.log('db: accepting connections on port ' + port + ' (after ' + attempts + ' tries)');
    process.exit(0);
  }
  attempts += 1;
  await new Promise((resolve) => setTimeout(resolve, 500));
}

console.log('db: still not accepting connections on port ' + port + ' after ' + timeoutSeconds + 's');
console.log(
  'db: check the database output (Windows: the window titled Gexo Academy database;' +
    ' elsewhere: .dev/db.log), then run this file again',
);
process.exit(1);
