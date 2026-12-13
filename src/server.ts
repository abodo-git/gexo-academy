import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';

const root = join(__dirname, '..', 'public');
// 4174: اللوحة تأخذ 4173 على جهازه، فلا يتصادم الموقعان.
const port = Number(process.env['PORT'] ?? 4174);

const types: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

async function fileFor(pathname: string): Promise<string | null> {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const candidate = normalize(join(root, rel));
  if (!candidate.startsWith(root + sep) && candidate !== root) return null;
  try {
    const st = await stat(candidate);
    if (st.isFile()) return candidate;
    if (st.isDirectory()) {
      const index = join(candidate, 'index.html');
      if ((await stat(index)).isFile()) return index;
    }
  } catch {
    if (extname(candidate) === '') {
      const withHtml = candidate + '.html';
      try {
        if ((await stat(withHtml)).isFile()) return withHtml;
      } catch {
        return null;
      }
    }
  }
  return null;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  void (async () => {
    const file = await fileFor(url.pathname);
    if (!file) {
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>لا صفحة</title><p>لا صفحة بهذا العنوان. <a href="/">الرئيسية</a></p>');
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': types[extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store',
    });
    res.end(body);
  })().catch((error: unknown) => {
    res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('خطأ في الخادم: ' + String(error));
  });
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`port ${port} is busy. Stop the other program, or run: PORT=4175 npm start`);
    console.error('(the panel uses 4173, so the site defaults to 4174)');
    process.exit(1);
  }
  throw error;
});

server.listen(port, '127.0.0.1', () => {
  // سطر إنجليزي: نافذة أوامر ويندوز قد لا تعرض العربي، والرابط يجب أن يُقرأ.
  console.log(`site: http://127.0.0.1:${port}/  (Ctrl+C to stop)`);
});
