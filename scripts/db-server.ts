/**
 * The local database: a real Postgres wire-protocol server on 127.0.0.1:5433,
 * backed by the embedded Postgres build and a directory in .dev/.
 *
 * The application never imports this. It connects to DATABASE_URL with the same
 * driver it uses in production, so the code path on a laptop is the code path on
 * the server.
 */
import './load-env.ts';
import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const dir = process.env.PGLITE_DIR ?? '.dev/pgdata';
const port = Number(process.env.PGLITE_PORT ?? 5433);

mkdirSync(dir, { recursive: true });

const db = await PGlite.create(dir);
const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1' });
await server.start();
console.log(`postgres listening on 127.0.0.1:${port} (data in ${dir})`);

const stop = async (): Promise<void> => {
  await server.stop();
  await db.close();
  process.exit(0);
};

process.on('SIGINT', stop);
process.on('SIGTERM', stop);
