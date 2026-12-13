import { NAV, SITE, COURSE, type NavItem } from '../data/site';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, TRACK_FORMS } from './ar';
import { esc } from './html';
import { luminance } from '../design/contrast';
import type { ActiveDesign } from '../design/active';

export interface PageOptions {
  readonly title: string;
  readonly description: string;
  readonly active: NavItem['id'] | null;
  readonly body: string;
  /** التصميم الفعّال: منه لون الأرضية واسم التصميم، لا من نسخة ثانية. */
  readonly design: ActiveDesign;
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

function footLinks(root: string): string {
  return NAV.map((item) => `<li><a href="${root}${item.href}">${esc(item.label)}</a></li>`).join('\n          ');
}

export function page(options: PageOptions): string {
  const { title, description, active, body, design } = options;
  const root = options.root ?? '';
  const dark = luminance(design.tokens['ground'] ?? '#ffffff') < 0.2;
  const year = new Date().getFullYear();
  return `<!doctype html>
<html lang="ar" dir="rtl" class="no-js" data-theme="${esc(design.id)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="${dark ? 'dark' : 'light'}">
<meta name="theme-color" content="${esc(design.tokens['ground'] ?? '#ffffff')}">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="icon" href="${FAVICON}">
<link rel="stylesheet" href="${root}design.css">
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
  <div class="wrap foot-grid">
    <div class="foot-id">
      <a class="brand foot-brand" href="${root}index.html"><span class="mark" aria-hidden="true">G</span><span class="brand-name">${esc(SITE.brand)}</span></a>
      <p class="foot-promise">كل درس ينتهي بشيء تفعله.</p>
    </div>
    <nav class="foot-links" aria-label="روابط التذييل">
      <p class="foot-h">الصفحات</p>
      <ul>
          ${footLinks(root)}
      </ul>
    </nav>
    <div class="foot-facts">
      <p class="foot-h">المنهج</p>
      <p class="foot-line">${esc(arCount(COURSE.lessons, LESSON_FORMS))} في ${esc(arCount(COURSE.tracks, TRACK_FORMS))} و${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}. تُقرأ على الهاتف أولًا، وتعمل دون فيديو.</p>
    </div>
  </div>
  <div class="wrap foot-base">
    <p class="foot-fine">لا تحليلات ولا تتبّع على هذا الموقع.</p>
    <p class="foot-fine">${esc(SITE.brand)} · ${year}</p>
  </div>
</footer>
</body>
</html>
`;
}
