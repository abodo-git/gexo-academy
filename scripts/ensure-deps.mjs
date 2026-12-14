/**
 * Decide whether dependencies need installing, and say which it is.
 * Exit codes: 0 dependencies are current, 3 install needed.
 */
import { existsSync, statSync } from 'node:fs';

const marker = 'node_modules/.package-lock.json';

if (!existsSync('node_modules')) {
  console.log('deps: node_modules is missing, installing');
  process.exit(3);
}
if (!existsSync(marker)) {
  console.log('deps: node_modules has no install record, installing');
  process.exit(3);
}
if (statSync('package-lock.json').mtimeMs > statSync(marker).mtimeMs) {
  console.log('deps: package-lock.json is newer than the last install, installing');
  process.exit(3);
}
console.log('deps: already installed, skipping npm ci');
process.exit(0);
