// بوّابة الخريطة: الأرقام التي يقولها الموقع يجب أن تكون أرقام الخريطة نفسها.
// تقرأ الملف المولّد، فلا تعتمد على كلام الصفحة عن نفسها.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = readFileSync(join(root, 'src', 'data', 'map.generated.ts'), 'utf8');

const grab = (name) => {
  const m = new RegExp(`export const ${name} = ([0-9]+);`).exec(src);
  if (!m) throw new Error(`لم أجد ${name} في الملف المولّد. شغّل npm run gen:map أولًا.`);
  return Number(m[1]);
};

const total = grab('TOTAL_LESSONS');
const chapters = grab('TOTAL_CHAPTERS');
const tracks = grab('TOTAL_TRACKS');
const written = grab('WRITTEN_LESSONS');

const errors = [];
if (total !== 91) errors.push(`عدد الدروس ${total}، والمتوقّع 91`);
if (chapters !== 22) errors.push(`عدد الفصول ${chapters}، والمتوقّع 22`);
if (tracks !== 8) errors.push(`عدد المسارات ${tracks}، والمتوقّع 8`);
if (written < 0 || written > total) errors.push(`عدد الدروس المكتوبة ${written} خارج المدى`);

const numbers = [...src.matchAll(/^\s*"n": ([0-9]+),$/gm)].map((m) => Number(m[1]));
if (numbers.length !== total) errors.push(`صفوف الدروس ${numbers.length}، والعدد المعلن ${total}`);
for (let i = 0; i < numbers.length; i++) {
  if (numbers[i] !== i + 1) { errors.push(`الترقيم غير متصل عند الموضع ${i + 1}`); break; }
}

const statuses = [...src.matchAll(/"status": "([^"]+)"/g)].map((m) => m[1]);
const known = new Set(['مكتوب', 'لم يبدأ']);
for (const s of new Set(statuses)) if (!known.has(s)) errors.push(`حالة غير معروفة في الخريطة: ${s}`);

const outcomes = [...src.matchAll(/"outcome": ""/g)].length;
if (outcomes > 0) errors.push(`${outcomes} درسًا بلا إثبات`);

if (errors.length > 0) {
  console.error('✗ بوّابة الخريطة:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}
console.log(`✓ الخريطة: ${total} درسًا · ${chapters} فصلًا · ${tracks} مسارات · مكتوب ${written}`);
