// Gate: western digits everywhere. 1, 2, 3 - never U+0660..U+0669 or U+06F0..U+06F9.
// It checks what we write, not the map.
// Console output is English on purpose: the Windows console mangles Arabic.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const EASTERN = /[\u0660-\u0669\u06F0-\u06F9]/;

const skipDirs = new Set(['node_modules', 'build', 'public', '.git', 'data']);
const skipFiles = new Set(['map.generated.ts']);

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (skipDirs.has(name)) continue;
      walk(p, out);
    } else if (/\.(ts|mjs|js|css|html|json|md)$/.test(name) && !skipFiles.has(name)) {
      out.push(p);
    }
  }
  return out;
}

const files = walk(root, []);
const hits = [];
for (const f of files) {
  const lines = readFileSync(f, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (EASTERN.test(line)) hits.push(`${relative(root, f)}:${i + 1}: ${line.trim().slice(0, 80)}`);
  });
}

if (hits.length > 0) {
  console.error('FAIL numerals gate: eastern Arabic digit found, expected western (123)\n' + hits.map((h) => '  - ' + h).join('\n'));
  process.exit(1);
}
console.log(`OK numerals: western digits in ${files.length} files`);
