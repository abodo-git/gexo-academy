/** نقطة دخول الواجهة: توجيه بسيط بالـhash بين اللوحة ومحرّر الدرس. */
import { el, toast } from './dom.js';
import { renderBoard } from './board.js';
import { renderLesson } from './lesson.js';
import { renderSettings } from './settings.js';
import { renderDesign } from './design.js';

const appHost = document.getElementById('app');
if (!appHost) throw new Error('عنصر #app غير موجود');
const host: HTMLElement = appHost;

let cleanup: (() => void) | null = null;

async function route(): Promise<void> {
  if (cleanup) {
    cleanup();
    cleanup = null;
  }
  const hash = window.location.hash || '#/board';
  const lessonMatch = /^#\/lesson\/([^/]+)$/.exec(hash);
  try {
    if (lessonMatch) {
      cleanup = await renderLesson(host, decodeURIComponent(lessonMatch[1] ?? ''));
    } else if (hash === '#/design') {
      await renderDesign(host);
    } else if (hash === '#/settings') {
      await renderSettings(host);
    } else if (hash === '#/settings/review') {
      await renderSettings(host, { openReview: true });
    } else if (hash === '#/import') {
      await renderBoard(host, { openImport: true });
    } else {
      await renderBoard(host);
    }
  } catch (error) {
    host.replaceChildren(
      el(
        'div',
        { class: 'fatal' },
        el('h1', null, 'تعذّر عرض الصفحة'),
        el('p', null, error instanceof Error ? error.message : 'خطأ غير متوقع'),
        el('a', { href: '#/board' }, 'عد إلى اللوحة'),
      ),
    );
    toast(error instanceof Error ? error.message : 'خطأ', 'error');
  }
}

window.addEventListener('hashchange', () => {
  void route();
});
void route();
