import { NAV, SITE, COURSE, type NavItem } from '../data/site';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, TRACK_FORMS } from './ar';
import { esc } from './html';

export interface PageOptions {
  readonly title: string;
  readonly description: string;
  readonly active: NavItem['id'] | null;
  readonly body: string;
  /**
   * بادئة روابط الصفحة. صفحات الجذر تستعمل '' كما هي،
   * وصفحة تحت /lesson/1/ تحتاج '/' حتى تعود روابطها إلى الجذر.
   */
  readonly root?: string;
}

const FAVICON =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%230b6b5a'/%3E%3Cpath d='M21.5 12.4a6 6 0 1 0 .1 7.4v-3.2h-3.9' fill='none' stroke='%23fff' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";

function navLinks(active: NavItem['id'] | null, root: string): string {
  return NAV.map((item) => {
    const current = item.id === active ? ' aria-current="page"' : '';
    return `<a href="${root}${item.href}"${current}>${esc(item.label)}</a>`;
  }).join('\n        ');
}

export function page(options: PageOptions): string {
  const { title, description, active, body } = options;
  const root = options.root ?? '';
  return `<!doctype html>
<html lang="ar" dir="rtl" class="no-js">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="theme-color" content="#fbfaf8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${root}styles.css">
</head>
<body>
<a class="skip" href="#main">تخطَّ إلى المحتوى</a>
<header class="site-head">
  <div class="wrap head-in">
    <a class="brand" href="${root}index.html"><span class="mark" aria-hidden="true">G</span><span class="brand-name">${esc(SITE.brand)}</span></a>
    <nav class="nav" aria-label="التنقّل">
        ${navLinks(active, root)}
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <div class="wrap">
    <p class="foot-brand">${esc(SITE.brand)}</p>
    <p class="foot-line">${esc(arCount(COURSE.lessons, LESSON_FORMS))} في ${esc(arCount(COURSE.tracks, TRACK_FORMS))} و${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}. تُقرأ على الهاتف أولًا.</p>
    <nav class="foot-nav" aria-label="روابط التذييل">
      ${NAV.map((i) => `<a href="${root}${i.href}">${esc(i.label)}</a>`).join(' · ')}
    </nav>
    <p class="foot-fine">لا تحليلات ولا تتبّع على هذا الموقع.</p>
  </div>
</footer>
</body>
</html>
`;
}
