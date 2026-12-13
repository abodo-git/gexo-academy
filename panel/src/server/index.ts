/**
 * خادم المشروع الوحيد: عملية واحدة على منفذ واحد.
 *
 *   /            الموقع للزوار  (site/public، يُبنى مسبقًا)
 *   /admin/      لوحة الإنتاج   (panel/public)
 *   /api/…       واجهة اللوحة   (JSON)
 *
 * اللوحة كانت خادمًا ثانيًا على منفذ آخر. لم تبقَ: مستودع واحد، وخادم واحد،
 * وعنوان واحد. مسارات اللوحة ثابتة تحت /admin/، وواجهتها تحت /api/ كما كانت،
 * فنداءات fetch('/api/…') في واجهة اللوحة تعمل بلا تعديل.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, StoreError, type Store, type SeedBody } from './store.js';
import { readMap, sha256 } from './importer.js';
import { isOutputKind } from '../shared/labels.js';
import type { ImportOptions, LessonDetail, LessonPatch, OutputPatch } from '../shared/types.js';
import type { PlansState } from '../shared/plans.js';
import { buildExport, diffPlans, validatePlans } from './plans.js';
import * as design from './design.js';

const here = path.dirname(fileURLToPath(import.meta.url)); // panel/dist/server
const PANEL_ROOT = path.resolve(here, '..', '..'); // panel/
const REPO_ROOT = path.resolve(PANEL_ROOT, '..'); // جذر المستودع
const PANEL_PUBLIC = path.join(PANEL_ROOT, 'public');
const SITE_ROOT = path.join(REPO_ROOT, 'site');
const SITE_PUBLIC = path.join(SITE_ROOT, 'public');
const PANEL_PREFIX = '/admin';

interface Config {
  port: number;
  mapPath: string;
  dataDir: string;
  lessonsDir: string;
}

interface ResolvedConfig extends Config {
  exportPath: string;
  designPath: string;
  seedBodyPath: string;
  seedBodyLesson: string;
  seedBodySource: string;
}

/** كل المسارات في config.json نسبية إلى جذر المستودع، لا إلى مجلد اللوحة. */
async function loadConfig(): Promise<ResolvedConfig> {
  const file = path.join(REPO_ROOT, 'config.json');
  let raw: Partial<
    Config & {
      exportPath: string;
      designPath: string;
      seedBodyPath: string;
      seedBodyLesson: string;
      seedBodySource: string;
    }
  > = {};
  if (existsSync(file)) {
    try {
      raw = JSON.parse(await readFile(file, 'utf8'));
    } catch {
      console.warn('config.json could not be read; using the defaults.');
    }
  }
  const at = (value: string): string => (path.isAbsolute(value) ? value : path.join(REPO_ROOT, value));
  return {
    // الخريطة أصل واحد في المستودع: لا نسخة ثانية داخل اللوحة.
    mapPath: at(raw.mapPath ?? path.join('الوحدات', 'خريطة-الدروس.csv')),
    dataDir: at(raw.dataDir ?? path.join('panel', 'data', 'store')),
    // ملف الأسعار الذي تصدّره اللوحة هو نفسه الذي يقرأه بناء الموقع: مسار واحد.
    exportPath: at(raw.exportPath ?? path.join('site', 'data', 'export', 'plans.json')),
    // ملفّ التصميم: المسار نفسه نمط ملفّ الأسعار. اللوحة تكتب، والموقع يقرأ.
    designPath: at(raw.designPath ?? path.join('site', 'data', 'export', 'design.json')),
    port: Number(process.env['PORT'] ?? raw.port ?? 4173),
    // نصوص الدروس أصل واحد في المستودع: اللوحة تكتب فيه، والموقع يبني منه.
    lessonsDir: at(raw.lessonsDir ?? path.join('الدروس')),
    seedBodyPath: at(raw.seedBodyPath ?? path.join('الدروس', 'الدرس-01.md')),
    seedBodyLesson: raw.seedBodyLesson ?? '1',
    seedBodySource: raw.seedBodySource ?? 'الدروس/الدرس-01.md',
  };
}

async function readSeedBodies(config: ResolvedConfig): Promise<Map<string, SeedBody>> {
  const map = new Map<string, SeedBody>();
  if (!existsSync(config.seedBodyPath)) return map;
  const text = await readFile(config.seedBodyPath, 'utf8');
  map.set(config.seedBodyLesson, { text, source: config.seedBodySource });
  return map;
}

async function runImport(store: Store, config: ResolvedConfig, options: ImportOptions = {}) {
  const seed = await readMap(config.mapPath);
  return store.importMap(seed, await readSeedBodies(config), options);
}

/**
 * ملف نص الدرس. الأصل الوحيد: الدروس/الدرس-NN.md.
 * ما في مخزن اللوحة نسخة للفهرس فقط، وكل قراءة للنص تأتي من الملف.
 */
function lessonFile(config: ResolvedConfig, number: number): string {
  return path.join(config.lessonsDir, `الدرس-${String(number).padStart(2, '0')}.md`);
}

async function withBodyFromFile(detail: LessonDetail, config: ResolvedConfig): Promise<LessonDetail> {
  const file = lessonFile(config, detail.lesson.number);
  try {
    const text = await readFile(file, 'utf8');
    return {
      ...detail,
      lesson: {
        ...detail.lesson,
        body: text,
        bodySource: path.relative(REPO_ROOT, file).split(path.sep).join('/'),
      },
    };
  } catch {
    return detail;
  }
}

async function mapChangedOnDisk(config: ResolvedConfig, storedSha: string): Promise<boolean> {
  if (!storedSha) return false;
  try {
    const raw = await readFile(config.mapPath, 'utf8');
    return sha256(raw) !== storedSha;
  } catch {
    return false;
  }
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(payload),
  });
  res.end(payload);
}

async function readJsonBody(req: IncomingMessage, limitBytes = 4 * 1024 * 1024): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > limitBytes) throw new StoreError('الجسم أكبر من المسموح.', 413);
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  const text = Buffer.concat(chunks).toString('utf8');
  try {
    return JSON.parse(text);
  } catch {
    throw new StoreError('الجسم ليس JSON صالحًا.');
  }
}

/** يقرأ حالة الخطط من جسم الطلب، ويترك التحقق لدالة التحقق. */
function parsePlansState(body: unknown): PlansState {
  const raw = (body ?? {}) as Record<string, unknown>;
  const plansRaw = raw['plans'];
  if (!Array.isArray(plansRaw)) {
    throw new StoreError('«الخطط»: الحقل مطلوب ولا يكون فارغًا.');
  }
  const plans = plansRaw.map((item, index) => {
    const entry = (item ?? {}) as Record<string, unknown>;
    const id =
      typeof entry['id'] === 'string' && entry['id'].trim() !== ''
        ? entry['id'].trim()
        : `plan-${index + 1}`;
    const includesRaw = entry['includes'];
    const includes = Array.isArray(includesRaw)
      ? includesRaw.map((line) => String(line).trim()).filter((line) => line !== '')
      : [];
    return {
      id,
      name: typeof entry['name'] === 'string' ? entry['name'] : '',
      amountMinor: Number(entry['amountMinor']),
      currency:
        typeof entry['currency'] === 'string' && entry['currency'] !== '' ? entry['currency'] : 'EGP',
      billingPeriod: String(entry['billingPeriod'] ?? '') as PlansState['plans'][number]['billingPeriod'],
      periodMonths: Number(entry['periodMonths']),
      includes,
      position: Number.isFinite(Number(entry['position'])) ? Number(entry['position']) : index,
      updatedAt: null,
    };
  });
  const trialRaw = (raw['trial'] ?? {}) as Record<string, unknown>;
  return {
    plans,
    trial: {
      scope: (typeof trialRaw['scope'] === 'string' ? trialRaw['scope'] : 'first_unit') as 'first_unit',
      units: Number(trialRaw['units'] ?? 1),
    },
    updatedAt: null,
    exportedAt: null,
  };
}

function asString(value: unknown, field: string): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new StoreError(`الحقل «${field}» يجب أن يكون نصًا.`);
  return value;
}

/**
 * يحوّل مسارًا من الطلب إلى ملف داخل مجلد مسموح، أو null.
 * الرفض هنا مقصود: أي محاولة خروج بـ .. أو بمسار مطلق لا تصل إلى ملف.
 */
async function resolveFile(base: string, relative: string): Promise<string | null> {
  let target: string;
  try {
    target = path.resolve(base, decodeURIComponent(relative));
  } catch {
    return null;
  }
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  try {
    const info = await stat(target);
    if (info.isFile()) return target;
    if (info.isDirectory()) {
      const index = path.join(target, 'index.html');
      if ((await stat(index)).isFile()) return index;
    }
  } catch {
    if (path.extname(target) === '') {
      const withHtml = `${target}.html`;
      try {
        if ((await stat(withHtml)).isFile()) return withHtml;
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function sendFile(res: ServerResponse, file: string): Promise<void> {
  const body = await readFile(file);
  res.writeHead(200, {
    'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

/** الموقع للزوار: / هو index.html، و /map يعمل مثل /map.html. */
async function serveSite(res: ServerResponse, pathname: string, designId: string | null): Promise<void> {
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = await resolveFile(SITE_PUBLIC, relative);
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(
      '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>لا صفحة</title>' +
        '<p>لا صفحة بهذا العنوان. <a href="/">الرئيسية</a> · <a href="/admin/">لوحة التحكم</a></p>',
    );
    return;
  }
  // معاينة تصميم قبل حفظه: الصفحة نفسها، وتغيير واحد في رابط الرموز.
  if (designId && file.endsWith('.html')) {
    const html = await readFile(file, 'utf8');
    const body = html.replace('href="/design.css"', `href="/design.css?design=${encodeURIComponent(designId)}"`)
      .replace('href="design.css"', `href="design.css?design=${encodeURIComponent(designId)}"`);
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(body);
    return;
  }
  await sendFile(res, file);
}

/**
 * اللوحة تحت /admin/. أي شيء آخر تحت هذا البادئة يُخدم من panel/public،
 * و /admin وحده يُحوَّل إلى /admin/ حتى تعمل المسارات النسبية في index.html.
 */
async function servePanel(res: ServerResponse, pathname: string, search: string): Promise<void> {
  if (pathname === PANEL_PREFIX) {
    res.writeHead(301, { location: `${PANEL_PREFIX}/${search}` });
    res.end();
    return;
  }
  let relative = pathname.slice(PANEL_PREFIX.length + 1);
  if (relative === '' || relative.endsWith('/')) relative += 'index.html';
  const file = await resolveFile(PANEL_PUBLIC, relative);
  if (!file) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('لا صفحة بهذا العنوان في اللوحة.');
    return;
  }
  await sendFile(res, file);
}

/**
 * صفحة الاشتراك وحدها تُرسم عند الطلب من ملف الأسعار الحالي،
 * فسعر يُحفظ في اللوحة يظهر في الصفحة فورًا بلا إعادة بناء.
 * وحدات البناء مُجمَّعة (site/build) وتُحمَّل بـ require: الموقع CommonJS واللوحة ESM.
 */
interface SitePlansSource {
  readonly state: string;
  readonly file: unknown;
  readonly path: string | null;
}

interface SitePlansModule {
  loadPlans(root: string): SitePlansSource;
}

interface SiteSubscribeModule {
  renderSubscribe(source: SitePlansSource): string;
}

interface SiteModules {
  readonly plans: SitePlansModule;
  readonly subscribe: SiteSubscribeModule;
}

const requireHere = createRequire(import.meta.url);
let siteModules: SiteModules | null | undefined;

function loadSiteModules(): SiteModules | null {
  if (siteModules !== undefined) return siteModules;
  try {
    siteModules = {
      plans: requireHere(path.join(SITE_ROOT, 'build', 'data', 'plans.js')) as SitePlansModule,
      subscribe: requireHere(path.join(SITE_ROOT, 'build', 'pages', 'subscribe.js')) as SiteSubscribeModule,
    };
  } catch {
    siteModules = null;
  }
  return siteModules;
}

function renderSubscribePage(config: ResolvedConfig): string | null {
  const modules = loadSiteModules();
  if (!modules) return null;
  try {
    return modules.subscribe.renderSubscribe(modules.plans.loadPlans(SITE_ROOT));
  } catch {
    // الملف لا يطابق العقد: تُخدم الصفحة المبنية بدلًا من صفحة نصفها فارغ.
    console.error('subscribe.html: the prices file did not validate; serving the built page.');
    return null;
  }
}

/**
 * وقت محلي بأرقام غربية، لنافذة الطرفية.
 * رسائل الطرفية إنجليزية عمدًا: نافذة ويندوز تشوّه العربية،
 * والرسائل العربية مكانها واجهة اللوحة و README.
 */
function stamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

async function main(): Promise<void> {
  const config = await loadConfig();
  const store = await openStore(config.dataDir);
  const meta = await store.readMeta();

  if (!meta['mapSha']) {
    const report = await runImport(store, config);
    console.log(
      `First import: ${report.lessons} lessons in ${report.units} chapters, ${report.statuses.length} statuses.`,
    );
  }

  const server = createServer((req, res) => {
    void handle(req, res, store, config).catch((error: unknown) => {
      if (res.headersSent) {
        res.end();
        return;
      }
      if (error instanceof StoreError) {
        sendJson(res, error.status, { error: error.message });
        return;
      }
      console.error(error);
      sendJson(res, 500, { error: 'خطأ في الخادم. التفاصيل في نافذة الطرفية.' });
    });
  });

  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `Port ${config.port} is busy. Close the other Gexo Academy window, or set PORT to another port.`,
      );
      process.exit(1);
    }
    throw error;
  });

  server.listen(config.port, '127.0.0.1', () => {
    const current = meta['importedAt'] ? stamp(meta['importedAt']) : 'just now';
    const address = `http://127.0.0.1:${config.port}`;
    console.log('');
    console.log('  Gexo Academy is running.');
    console.log(`  Site for visitors : ${address}/`);
    console.log(`  Panel             : ${address}/admin/`);
    console.log(`  Prices            : ${address}/admin/#/settings`);
    console.log(`  Storage: ${store.kind === 'sqlite' ? 'SQLite' : 'JSON'} | Map: ${config.mapPath}`);
    console.log(`  Last import: ${current}`);
    console.log('  Close this window to stop the server.');
    console.log('');
    if (process.env['GEXO_NO_OPEN'] !== '1') openBrowser(`${address}/`);
  });
}

/** يفتح المتصفح وحده، حتى يكون التشغيل أمرًا واحدًا. */
function openBrowser(url: string): void {
  const command =
    process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] :
    process.platform === 'darwin' ? ['open', [url]] :
    ['xdg-open', [url]];
  try {
    const child = spawn(command[0] as string, command[1] as string[], {
      stdio: 'ignore',
      detached: true,
    });
    child.on('error', () => undefined);
    child.unref();
  } catch {
    /* لا مشكلة: العنوان مطبوع في الطرفية */
  }
}

async function handle(
  req: IncomingMessage,
  res: ServerResponse,
  store: Store,
  config: ResolvedConfig,
): Promise<void> {
  const url = new URL(req.url ?? '/', `http://127.0.0.1:${config.port}`);
  const pathname = url.pathname;
  const method = req.method ?? 'GET';

  if (pathname === '/api/config' && method === 'GET') {
    const meta = await store.readMeta();
    sendJson(res, 200, {
      store: store.kind === 'sqlite' ? 'SQLite' : 'JSON',
      mapPath: meta['mapPath'] ?? config.mapPath,
      version: '0.2.0',
    });
    return;
  }

  if (pathname === '/api/board' && method === 'GET') {
    const board = await store.board();
    board.meta.mapChangedOnDisk = await mapChangedOnDisk(config, board.meta.mapSha);
    sendJson(res, 200, board);
    return;
  }

  if (pathname === '/api/import/preview' && method === 'GET') {
    const preview = await store.preview(await readMap(config.mapPath));
    sendJson(res, 200, preview);
    return;
  }

  if (pathname === '/api/import' && method === 'POST') {
    const body = (await readJsonBody(req)) as Record<string, unknown>;
    const rawTake = body['takeMapStatus'];
    if (rawTake !== undefined && !Array.isArray(rawTake)) {
      throw new StoreError('takeMapStatus يجب أن تكون قائمة معرّفات دروس.');
    }
    const takeMapStatus = Array.isArray(rawTake)
      ? rawTake.filter((item): item is string => typeof item === 'string')
      : [];
    const report = await runImport(store, config, { takeMapStatus });
    sendJson(res, 200, report);
    return;
  }

  if (pathname === '/design.css' && method === 'GET') {
    // الرموز تُخدم عند الطلب من ملفّ اللوحة: حفظ تصميم يظهر من التحميل التالي، بلا إعادة بناء.
    let css: string;
    try {
      css = design.css(SITE_ROOT, config.designPath, url.searchParams.get('design'));
    } catch {
      css = '';
    }
    res.writeHead(200, {
      'content-type': 'text/css; charset=utf-8',
      'cache-control': 'no-store',
    });
    res.end(css);
    return;
  }

  if (pathname === '/api/design' && method === 'GET') {
    sendJson(res, 200, design.state(SITE_ROOT, config.designPath));
    return;
  }

  if (pathname === '/api/design/check' && method === 'POST') {
    const body = (await readJsonBody(req)) as Record<string, unknown>;
    const tokens = (body['tokens'] ?? {}) as Record<string, unknown>;
    sendJson(res, 200, design.check(SITE_ROOT, tokens));
    return;
  }

  if (pathname === '/api/design/preview' && method === 'POST') {
    const body = (await readJsonBody(req)) as Record<string, unknown>;
    const tokens = (body['tokens'] ?? {}) as Record<string, unknown>;
    sendJson(res, 200, design.preview(SITE_ROOT, tokens));
    return;
  }

  if (pathname === '/api/design' && method === 'POST') {
    const body = (await readJsonBody(req)) as Record<string, unknown>;
    const active = typeof body['active'] === 'string' ? body['active'] : '';
    const rawDesigns = Array.isArray(body['designs']) ? body['designs'] : [];
    const designs = rawDesigns.map((entry) => {
      const row = (entry ?? {}) as Record<string, unknown>;
      return {
        id: typeof row['id'] === 'string' ? row['id'] : '',
        name: typeof row['name'] === 'string' ? row['name'] : '',
        note: typeof row['note'] === 'string' ? row['note'] : '',
        tokens: (row['tokens'] ?? {}) as Record<string, unknown>,
      };
    });
    const result = design.save(SITE_ROOT, config.designPath, { active, designs });
    if (!result.check.ok) {
      sendJson(res, 400, {
        error: result.check.issues[0]?.message ?? 'لم يُحفظ التصميم.',
        ...result.check,
        state: result.state,
      });
      return;
    }
    console.log(`Design exported to ${config.designPath} (active: ${active})`);
    sendJson(res, 200, { state: result.state, check: result.check, path: config.designPath });
    return;
  }

  if (pathname === '/api/plans' && method === 'GET') {
    sendJson(res, 200, await store.plans());
    return;
  }

  if (pathname === '/api/plans/preview' && method === 'POST') {
    const state = parsePlansState(await readJsonBody(req));
    const current = await store.plans();
    const issues = validatePlans(state);
    sendJson(res, 200, {
      ok: issues.length === 0,
      issues,
      changes: diffPlans(current, state),
      exportAt: new Date().toISOString(),
    });
    return;
  }

  if (pathname === '/api/plans' && method === 'POST') {
    const state = parsePlansState(await readJsonBody(req));
    const issues = validatePlans(state);
    if (issues.length > 0) {
      sendJson(res, 400, { error: issues[0]?.message ?? 'لم تُحفظ الخطط.', issues });
      return;
    }
    const saved = await store.savePlans(state);
    const payload = buildExport(saved, new Date());
    await mkdir(path.dirname(config.exportPath), { recursive: true });
    await writeFile(config.exportPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    await store.markExported(payload.generatedAt);
    // ملف الأسعار هو نفسه الذي يقرأه الموقع، فالصفحة تعرضه من الطلب التالي.
    console.log(`Prices exported to ${config.exportPath}`);
    sendJson(res, 200, {
      state: await store.plans(),
      export: payload,
      exportPath: config.exportPath,
    });
    return;
  }

  if (pathname === '/api/plans/export' && method === 'GET') {
    const state = await store.plans();
    if (!state.exportedAt) {
      throw new StoreError('لم يُصدَّر ملف الأسعار بعد. اضبط الأسعار واحفظها أولًا.', 409);
    }
    let payload: string;
    try {
      payload = await readFile(config.exportPath, 'utf8');
    } catch {
      payload = `${JSON.stringify(buildExport(state, new Date(state.exportedAt)), null, 2)}\n`;
    }
    res.writeHead(200, {
      'content-type': 'application/json; charset=utf-8',
      'content-disposition': 'attachment; filename="plans.json"',
      'cache-control': 'no-store',
    });
    res.end(payload);
    return;
  }

  const lessonMatch = /^\/api\/lesson\/([^/]+)$/.exec(pathname);
  if (lessonMatch) {
    const id = decodeURIComponent(lessonMatch[1] ?? '');
    if (method === 'GET') {
      const found = await store.lesson(id);
      if (!found) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
      const detail = await withBodyFromFile(found, config);
      detail.meta.mapChangedOnDisk = await mapChangedOnDisk(config, detail.meta.mapSha);
      sendJson(res, 200, detail);
      return;
    }
    if (method === 'POST') {
      const body = (await readJsonBody(req)) as Record<string, unknown>;
      const patch: LessonPatch = {};
      const status = asString(body['status'], 'status');
      const text = asString(body['body'], 'body');
      if (status !== undefined) patch.status = status;
      if (text !== undefined) patch.body = text;
      if (text !== undefined) {
        // الحفظ يذهب إلى ملف الدرس في المستودع، لا إلى صفّ في المخزن.
        const current = await store.lesson(id);
        if (!current) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
        const file = lessonFile(config, current.lesson.number);
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(file, text, 'utf8');
      }
      const saved = await store.saveLesson(id, patch);
      sendJson(res, 200, await withBodyFromFile(saved, config));
      return;
    }
    throw new StoreError('طريقة غير مدعومة.', 405);
  }

  const outputMatch = /^\/api\/lesson\/([^/]+)\/outputs\/([^/]+)$/.exec(pathname);
  if (outputMatch && method === 'POST') {
    const lessonId = decodeURIComponent(outputMatch[1] ?? '');
    const kind = decodeURIComponent(outputMatch[2] ?? '');
    if (!isOutputKind(kind)) throw new StoreError(`مخرج غير معروف: ${kind}`, 404);
    const body = (await readJsonBody(req)) as Record<string, unknown>;
    const patch: OutputPatch = {};
    const status = asString(body['status'], 'status');
    const notes = asString(body['notes'], 'notes');
    const link = asString(body['link'], 'link');
    if (status !== undefined) patch.status = status;
    if (notes !== undefined) patch.notes = notes;
    if (link !== undefined) patch.link = link;
    const detail = await store.saveOutput(lessonId, kind, patch);
    sendJson(res, 200, detail);
    return;
  }

  if (pathname.startsWith('/api/')) {
    throw new StoreError('مسار غير معروف.', 404);
  }

  if (pathname === PANEL_PREFIX || pathname.startsWith(`${PANEL_PREFIX}/`)) {
    await servePanel(res, pathname, url.search);
    return;
  }

  if (method === 'GET' && (pathname === '/subscribe.html' || pathname === '/subscribe')) {
    const html = renderSubscribePage(config);
    if (html !== null) {
      res.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
      });
      res.end(html);
      return;
    }
  }

  await serveSite(res, pathname, url.searchParams.get('design'));
}

main().catch((error: unknown) => {
  console.error('Gexo Academy did not start:', error instanceof Error ? error.message : error);
  process.exit(1);
});
