// تصفية الخريطة: بحث بالكلمة، وتصفية بالمسار، مع عدّ النتائج.
// بلا جافاسكربت تبقى الخريطة كاملة وتُفتح الفصول بالنقر: الصفحة تعمل وحدها.
import { readLesson } from './progress.js';

interface Forms {
  readonly one: string;
  readonly two: string;
  readonly few: string;
  readonly many: string;
  readonly zero: string;
}

const LESSONS: Forms = { one: 'درس واحد', two: 'درسان', few: 'دروس', many: 'درسًا', zero: 'لا دروس' };

function arCount(n: number, forms: Forms): string {
  if (n === 0) return forms.zero;
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

/** يوحّد الحروف: التشكيل والتطويل، والألف والياء والتاء المربوطة. */
function norm(value: string): string {
  return value
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const input = document.querySelector<HTMLInputElement>('#q');
const count = document.querySelector<HTMLElement>('#count');
const empty = document.querySelector<HTMLElement>('#empty');
const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('.chip'));
const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-track-section]'));

let selected = 'all';

function apply(): void {
  const q = input ? norm(input.value) : '';
  let total = 0;

  for (const section of sections) {
    const trackKey = section.dataset['track'] ?? '';
    let sectionVisible = 0;

    for (const chapter of Array.from(section.querySelectorAll<HTMLElement>('[data-chapter]'))) {
      let chapterVisible = 0;
      for (const lesson of Array.from(chapter.querySelectorAll<HTMLElement>('[data-lesson]'))) {
        const hay = norm(lesson.dataset['search'] ?? '');
        const ok = (q === '' || hay.includes(q)) && (selected === 'all' || selected === trackKey);
        lesson.hidden = !ok;
        if (ok) chapterVisible++;
      }
      chapter.hidden = chapterVisible === 0;
      if (chapter instanceof HTMLDetailsElement) {
        if (chapterVisible > 0 && q !== '') chapter.open = true;
        if (chapterVisible === 0) chapter.open = false;
      }
      sectionVisible += chapterVisible;
    }

    section.hidden = sectionVisible === 0;
    total += sectionVisible;
  }

  if (count) count.textContent = arCount(total, LESSONS);
  if (empty) empty.hidden = total !== 0;
}

if (input) input.addEventListener('input', apply);

for (const chip of chips) {
  chip.addEventListener('click', () => {
    selected = chip.dataset['track'] ?? 'all';
    for (const other of chips) other.setAttribute('aria-pressed', String(other === chip));
    apply();

/**
 * تقدّم الدروس المكتوبة: يُقرأ من هذا المتصفح وحده.
 * الخريطة تُبنى على الخادم، فلا تعرف من أنجز ماذا؛ هذه السطور تضع الحالة في مكانها.
 */
function paintProgress(): void {
  for (const row of Array.from(document.querySelectorAll<HTMLElement>('[data-page]'))) {
    const n = Number(row.dataset['n'] ?? '');
    const line = row.querySelector<HTMLElement>('[data-progress]');
    if (!line || !Number.isFinite(n)) continue;
    const progress = readLesson(n);
    if (!progress) continue;
    if (progress.done) {
      line.textContent = 'أنجزت';
      line.classList.add('is-done');
      line.hidden = false;
    } else if (progress.written > 0) {
      line.textContent = `${progress.written} من ${progress.total} إجابات`;
      line.hidden = false;
    }
  }
}

paintProgress();
  });
}

apply();

/**
 * تقدّم الدروس المكتوبة: يُقرأ من هذا المتصفح وحده.
 * الخريطة تُبنى على الخادم، فلا تعرف من أنجز ماذا؛ هذه السطور تضع الحالة في مكانها.
 */
function paintProgress(): void {
  for (const row of Array.from(document.querySelectorAll<HTMLElement>('[data-page]'))) {
    const n = Number(row.dataset['n'] ?? '');
    const line = row.querySelector<HTMLElement>('[data-progress]');
    if (!line || !Number.isFinite(n)) continue;
    const progress = readLesson(n);
    if (!progress) continue;
    if (progress.done) {
      line.textContent = 'أنجزت';
      line.classList.add('is-done');
      line.hidden = false;
    } else if (progress.written > 0) {
      line.textContent = `${progress.written} من ${progress.total} إجابات`;
      line.hidden = false;
    }
  }
}

paintProgress();
