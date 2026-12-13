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
  throw new Error('site/build/client/map.js is missing: run tsc -p site/tsconfig.client.json before this file');
}
copyFileSync(clientJs, join(outDir, 'map.js'));

const total = pages.reduce((sum, [, html]) => sum + Buffer.byteLength(html, 'utf8'), 0);
// Console output is English on purpose: the Windows console mangles Arabic.
const plansLine =
  plans.state === 'panel'
    ? `prices: from the panel export ${plans.path} (generated ${plans.file?.generatedAt ?? ''})`
    : plans.state === 'sample'
      ? `prices: sample values from ${plans.path} - no panel export yet`
      : 'prices: none yet - the page says so and shows no number';

console.log(`built: ${pages.length} pages -> site/public/`);
console.log(
  `site/public: ${pages.length} pages (${(total / 1024).toFixed(1)} kB) - ` +
    `${TOTAL_LESSONS} lessons, ${TOTAL_CHAPTERS} chapters, ${TOTAL_TRACKS} tracks, ${WRITTEN_LESSONS} written`,
);
console.log(plansLine);
