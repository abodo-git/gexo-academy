// Gate: the numbers the site states must be the map's own numbers.
// It reads the generated file, so it does not trust the page about itself.
// Console output is English on purpose: the Windows console mangles Arabic.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = readFileSync(join(root, 'src', 'data', 'map.generated.ts'), 'utf8');

const grab = (name) => {
  const m = new RegExp(`export const ${name} = ([0-9]+);`).exec(src);
  if (!m) throw new Error(`${name} is missing from the generated file. Run npm run build:site first.`);
  return Number(m[1]);
};

const total = grab('TOTAL_LESSONS');
const chapters = grab('TOTAL_CHAPTERS');
const tracks = grab('TOTAL_TRACKS');
const written = grab('WRITTEN_LESSONS');

const errors = [];
if (total !== 91) errors.push(`lessons ${total}, expected 91`);
if (chapters !== 22) errors.push(`chapters ${chapters}, expected 22`);
if (tracks !== 8) errors.push(`tracks ${tracks}, expected 8`);
if (written < 0 || written > total) errors.push(`written lessons ${written} out of range`);

const numbers = [...src.matchAll(/^\s*"n": ([0-9]+),$/gm)].map((m) => Number(m[1]));
if (numbers.length !== total) errors.push(`lesson rows ${numbers.length}, declared total ${total}`);
for (let i = 0; i < numbers.length; i++) {
  if (numbers[i] !== i + 1) { errors.push(`numbering not continuous at position ${i + 1}`); break; }
}

const statuses = [...src.matchAll(/"status": "([^"]+)"/g)].map((m) => m[1]);
const known = new Set(['مكتوب', 'لم يبدأ']);
for (const s of new Set(statuses)) if (!known.has(s)) errors.push(`unknown status in the map: ${s}`);

const outcomes = [...src.matchAll(/"outcome": ""/g)].length;
if (outcomes > 0) errors.push(`${outcomes} lessons with no outcome`);

if (errors.length > 0) {
  console.error('FAIL map gate:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log(`OK map: ${total} lessons, ${chapters} chapters, ${tracks} tracks, ${written} written`);
