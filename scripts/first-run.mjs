/**
 * Create .env.local on a first run, with a generated auth secret.
 * ASCII output only: it is read in a Windows console.
 */

import { randomBytes } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';

const FILE = '.env.local';

if (existsSync(FILE)) {
  console.log('env: .env.local already exists, keeping it');
  process.exit(0);
}

const secret = randomBytes(32).toString('base64');
const body = [
  `BETTER_AUTH_SECRET=${secret}`,
  'BETTER_AUTH_URL=http://127.0.0.1:3000',
  'DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres',
  '',
].join('\n');

writeFileSync(FILE, body, 'utf8');
console.log('env: wrote .env.local with a new auth secret');
