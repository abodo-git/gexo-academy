/**
 * خادم اللوحة: HTTP عارٍ على Node، بلا اعتماديات.
 * يقدّم الواجهة من public/، ويقدّم JSON من /api/.
 */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, StoreError, type Store, type SeedBody } from './store.js';
import { readMap, sha256 } from './importer.js';
import { isOutputKind } from '../shared/labels.js';
import type { ImportOptions, LessonPatch, OutputPatch } from '../shared/types.js';
import type { PlansState } from '../shared/plans.js';
import { buildExport, diffPlans, validatePlans } from './plans.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..');

interface Config {
  port: number;
  mapPath: string;
  dataDir: string;
}

interface ResolvedConfig extends Config {
  exportPath: string;
  seedBodyPath: string;
  seedBodyLesson: string;
  seedBodySource: string;
}

async function loadConfig(): Promise<ResolvedConfig> {
  const file = path.join(ROOT, 'config.json');
  let raw: Partial<
    Config & {
      exportPath: string;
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
  const mapPath = raw.mapPath ?? path.join('data', 'خريطة-الدروس.csv');
  const dataDir = raw.dataDir ?? path.join('data', 'store');
  const exportPath = raw.exportPath ?? path.join('data', 'export', 'plans.json');
  return {
    exportPath: path.isAbsolute(exportPath) ? exportPath : path.join(ROOT, exportPath),
    port: Number(process.env['PORT'] ?? raw.port ?? 4173),
    mapPath: path.isAbsolute(mapPath) ? mapPath : path.join(ROOT, mapPath),
    dataDir: path.isAbsolute(dataDir) ? dataDir : path.join(ROOT, dataDir),
    seedBodyPath: path.join(ROOT, raw.seedBodyPath ?? path.join('data', 'الدرس-01.md')),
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

async function serveStatic(res: ServerResponse, pathname: string): Promise<void> {
  const publicDir = path.join(ROOT, 'public');
  const relative = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const target = path.resolve(publicDir, relative);
  if (!target.startsWith(publicDir)) {
    res.writeHead(403).end('ممنوع');
    return;
  }
  try {
    const info = await stat(target);
    if (!info.isFile()) throw new Error('not a file');
    const body = await readFile(target);
    res.writeHead(200, {
      'content-type': MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream',
      'content-length': body.length,
      'cache-control': 'no-store',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('غير موجود');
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
      `First import: ${report.lessons} lessons in ${report.units} chapters; statuses: ${report.statuses.join(', ')}`,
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
        `Port ${config.port} is busy. Close the other panel window, or change "port" in config.json.`,
      );
      process.exit(1);
    }
    throw error;
  });

  server.listen(config.port, '127.0.0.1', () => {
    const current = meta['importedAt'] ? stamp(meta['importedAt']) : 'just now';
    const address = `http://127.0.0.1:${config.port}`;
    console.log('');
    console.log(`  Gexo Academy panel is running at ${address}`);
    console.log(`  Storage: ${store.kind === 'sqlite' ? 'SQLite' : 'JSON'} | Map: ${config.mapPath}`);
    console.log(`  Last import: ${current}`);
    console.log('  Close this window to stop the panel.');
    console.log('');
    if (process.env['GEXO_NO_OPEN'] !== '1') openBrowser(address);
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
      version: '0.1.0',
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
      throw new StoreError('takeMapStatus يجب أن يكون قائمة معرّفات دروس.');
    }
    const takeMapStatus = Array.isArray(rawTake)
      ? rawTake.filter((item): item is string => typeof item === 'string')
      : [];
    const report = await runImport(store, config, { takeMapStatus });
    sendJson(res, 200, report);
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
      const detail = await store.lesson(id);
      if (!detail) throw new StoreError(`لا يوجد درس برقم ${id}.`, 404);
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
      const detail = await store.saveLesson(id, patch);
      sendJson(res, 200, detail);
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

  await serveStatic(res, pathname);
}

main().catch((error: unknown) => {
  console.error('The panel did not start:', error instanceof Error ? error.message : error);
  process.exit(1);
});
