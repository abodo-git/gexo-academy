import { mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { renderHome } from './pages/home';
import { renderMapPage } from './pages/map';
import { renderFeatures } from './pages/features';
import { renderSubscribe } from './pages/subscribe';
import { loadPlans } from './data/plans';
import { TOTAL_LESSONS, TOTAL_CHAPTERS, TOTAL_TRACKS, WRITTEN_LESSONS } from './data/map.generated';

const root = join(__dirname, '..');
const outDir = join(root, 'public');

const plans = loadPlans(root);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const pages: readonly (readonly [string, string])[] = [
  ['index.html', renderHome()],
  ['map.html', renderMapPage()],
  ['features.html', renderFeatures()],
  ['subscribe.html', renderSubscribe(plans)],
];

for (const [name, html] of pages) writeFileSync(join(outDir, name), html, 'utf8');

copyFileSync(join(root, 'src', 'styles', 'main.css'), join(outDir, 'styles.css'));

const clientJs = join(root, 'build', 'client', 'map.js');
if (!existsSync(clientJs)) {
  throw new Error('لا build/client/map.js: شغّل tsc -p tsconfig.client.json قبل هذا الملف');
}
copyFileSync(clientJs, join(outDir, 'map.js'));

const total = pages.reduce((sum, [, html]) => sum + Buffer.byteLength(html, 'utf8'), 0);
const plansLine =
  plans.state === 'panel'
    ? `الأسعار من ${plans.path} (${plans.file?.generatedAtLabel ?? ''})`
    : plans.state === 'sample'
      ? `الأسعار تجريبية: لا ${'data/export/plans.json'} بعد، تُقرأ ${plans.path}`
      : 'لا أسعار: الصفحة تقول ذلك ولا تعرض رقمًا';

console.log(`built: ${pages.length} pages -> public/`);
console.log(
  `public/: ${pages.length} صفحات (${(total / 1024).toFixed(1)} ك.ب) · ` +
    `${TOTAL_LESSONS} درسًا · ${TOTAL_CHAPTERS} فصلًا · ${TOTAL_TRACKS} مسارات · مكتوب ${WRITTEN_LESSONS}`,
);
console.log(plansLine);
