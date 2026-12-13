// Gate: one server, one port, both surfaces.
// It starts the built server on a spare port and proves the routes a person
// actually uses: the site at /, the panel at /admin/, the panel's API from the
// page it is served on, and a cold request to /admin/ (which is what a hard
// refresh on /admin/#/settings sends, because the hash never reaches the server).
// Console output is English on purpose: the Windows console mangles Arabic.
import { spawn } from 'node:child_process';
import { request } from 'node:http';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const port = Number(process.env['CHECK_PORT'] ?? 4183);

const serverEntry = join(root, 'panel', 'dist', 'server', 'index.js');
const siteIndex = join(root, 'site', 'public', 'index.html');
if (!existsSync(serverEntry) || !existsSync(siteIndex)) {
  console.error('FAIL server gate: nothing built. Run npm run build first.');
  process.exit(1);
}

const failures = [];
function ok(condition, message) {
  if (!condition) failures.push(message);
}

function rawGet(pathname) {
  return new Promise((resolve) => {
    const req = request(
      { host: '127.0.0.1', port, path: pathname, method: 'GET' },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on('error', () => resolve({ status: 0, headers: {}, body: '' }));
    req.end();
  });
}

const child = spawn(process.execPath, [serverEntry], {
  cwd: root,
  env: { ...process.env, PORT: String(port), GEXO_NO_OPEN: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
child.stdout.on('data', (chunk) => { log += String(chunk); });
child.stderr.on('data', (chunk) => { log += String(chunk); });
const stop = () => { try { child.kill(); } catch { /* already gone */ } };
process.on('exit', stop);

async function waitForServer() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    const res = await rawGet('/');
    if (res.status === 200) return true;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return false;
}

try {
  const up = await waitForServer();
  ok(up, `the server did not answer on port ${port}\n${log}`);
  if (!up) throw new Error('server did not start');

  const home = await rawGet('/');
  ok(home.status === 200, `GET / -> ${home.status}`);
  ok(String(home.headers['content-type'] ?? '').includes('text/html'), 'GET / is not html');
  ok(home.body.includes('Gexo Academy'), 'GET / is not the site home');
  const navTitles = new Map([
    ['map.html', 'خريطة الدورات'],
    ['features.html', 'المميزات'],
    ['subscribe.html', 'الاشتراك'],
  ]);
  const navLinks = [...home.body.matchAll(/<a[^>]+href="([^"]+\.html)"[^>]*>/g)].map((match) => match[1]);
  for (const [href, marker] of navTitles) {
    ok(navLinks.includes(href), `the home page has no nav link to ${href}: the site pages are not reachable by tapping`);
    if (!navLinks.includes(href)) continue;
    // Resolve the link the way a browser does, from the page it sits on, then follow it.
    const landedPath = new URL(href, `http://127.0.0.1:${port}/`).pathname;
    const landed = await rawGet(landedPath);
    ok(landed.status === 200, `tapping ${href} from / lands on ${landed.status}`);
    const title = /<title>([^<]*)<\/title>/.exec(landed.body)?.[1] ?? '';
    ok(title.includes(marker), `tapping ${href} from / landed on "${title}", expected the ${marker} page`);
  }

  for (const page of ['/map.html', '/features.html', '/subscribe.html', '/map']) {
    const res = await rawGet(page);
    ok(res.status === 200, `GET ${page} -> ${res.status}`);
    ok(res.body.length > 1500, `GET ${page} looks empty (${res.body.length} bytes)`);
  }

  const subscribe = await rawGet('/subscribe.html');
  ok(subscribe.body.includes('الاشتراك'), 'the subscribe page does not render');

  const adminNoSlash = await rawGet('/admin');
  ok(adminNoSlash.status === 301, `GET /admin -> ${adminNoSlash.status}, expected 301 to /admin/`);
  ok(adminNoSlash.headers['location'] === '/admin/', `GET /admin redirects to ${String(adminNoSlash.headers['location'])}`);

  const admin = await rawGet('/admin/');
  ok(admin.status === 200, `GET /admin/ -> ${admin.status}`);
  ok(admin.body.includes('js/client/app.js'), 'the panel shell does not load js/client/app.js relative to /admin/');
  ok(admin.body.includes('styles.css'), 'the panel shell does not load styles.css relative to /admin/');
  ok(admin.body.includes('dir="rtl"'), 'the panel shell is not the panel');

  const panelCss = await rawGet('/admin/styles.css');
  ok(panelCss.status === 200, `GET /admin/styles.css -> ${panelCss.status}`);
  const panelJs = await rawGet('/admin/js/client/app.js');
  ok(panelJs.status === 200, `GET /admin/js/client/app.js -> ${panelJs.status}`);
  ok(String(panelJs.headers['content-type'] ?? '').includes('javascript'), 'the panel client is served with the wrong content type');

  const board = await rawGet('/api/board');
  ok(board.status === 200, `GET /api/board -> ${board.status}`);
  let boardJson = null;
  try { boardJson = JSON.parse(board.body); } catch { ok(false, 'GET /api/board is not JSON'); }
  if (boardJson) {
    const units = Array.isArray(boardJson.units) ? boardJson.units : [];
    const lessons = units.reduce((sum, unit) => sum + (Array.isArray(unit.lessons) ? unit.lessons.length : 0), 0);
    ok(lessons === 91, `the board has ${lessons} lessons, expected 91`);
    ok(boardJson.meta?.totalLessons === 91, `the board meta says ${String(boardJson.meta?.totalLessons)} lessons, expected 91`);
  }

  const plans = await rawGet('/api/plans');
  ok(plans.status === 200, `GET /api/plans -> ${plans.status}`);
  const exportRes = await rawGet('/api/plans/export');
  ok([200, 409].includes(exportRes.status), `GET /api/plans/export -> ${exportRes.status}, expected 200 or 409`);

  const escape = await rawGet('/admin/../package.json');
  ok(!escape.body.includes('"devDependencies"'), 'GET /admin/../package.json read a file outside the panel folder');

  ok((await rawGet('/nope.html')).status === 404, 'GET /nope.html is not 404');
  ok((await rawGet('/admin/nope.js')).status === 404, 'GET /admin/nope.js is not 404');
} catch (error) {
  failures.push(error instanceof Error ? error.message : String(error));
}

stop();

if (failures.length > 0) {
  console.error('FAIL server gate:\n' + failures.map((line) => '  - ' + line).join('\n'));
  process.exit(1);
}
console.log(`OK server: site at /, panel at /admin/, panel API at /api/ - one process on port ${port}`);
