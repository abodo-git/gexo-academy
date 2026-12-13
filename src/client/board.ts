/** لوحة الدروس: 91 درسًا مجمّعة بالمسار ثم بالفصل، وحالة كل درس ومخرجاته. */
import { api, clear, el, timeLabel, toast } from './dom.js';
import { OUTPUT_KINDS, OUTPUT_LABEL } from '../shared/labels.js';
import type { Board, ImportReport, LessonSummary, UnitWithLessons } from '../shared/types.js';

interface Filters {
  query: string;
  track: string;
  status: string;
}

function statusTone(statuses: string[], status: string): string {
  const index = statuses.indexOf(status);
  return `s${index < 0 ? 0 : index}`;
}

function statusClass(statuses: string[], status: string): string {
  return `chip ${statusTone(statuses, status)}`;
}

function matches(lesson: LessonSummary, filters: Filters): boolean {
  if (filters.status && lesson.status !== filters.status) return false;
  if (filters.query) {
    const needle = filters.query.trim();
    if (needle) {
      const haystack = `${lesson.number} ${lesson.title} ${lesson.outcome}`;
      if (!haystack.includes(needle)) return false;
    }
  }
  return true;
}

function lessonRow(lesson: LessonSummary, statuses: string[]): HTMLElement {
  const outputs = el(
    'div',
    { class: 'dots' },
    ...OUTPUT_KINDS.map((kind) => {
      const row = lesson.outputs.find((o) => o.kind === kind);
      const status = row?.status ?? '';
      return el('span', {
        class: `dot ${statusTone(statuses, status)}`,
        title: `${OUTPUT_LABEL[kind]}: ${status || '—'}`,
        'aria-label': `${OUTPUT_LABEL[kind]}: ${status || '—'}`,
      });
    }),
  );

  return el(
    'a',
    { class: 'lesson-row', href: `#/lesson/${lesson.id}` },
    el('span', { class: 'num' }, String(lesson.number)),
    el(
      'span',
      { class: 'lesson-main' },
      el('span', { class: 'lesson-title' }, lesson.title),
      el('span', { class: 'lesson-outcome' }, lesson.outcome),
    ),
    el(
      'span',
      { class: 'lesson-flags' },
      lesson.hasBody ? el('span', { class: 'flag has-text' }, 'نص') : el('span', { class: 'flag no-text' }, 'بلا نص'),
      outputs,
    ),
    el('span', { class: statusClass(statuses, lesson.status) }, lesson.status),
  );
}

function unitCard(unit: UnitWithLessons, statuses: string[], filters: Filters): HTMLElement | null {
  const visible = unit.lessons.filter((lesson) => matches(lesson, filters));
  if (visible.length === 0) return null;

  const counts = new Map<string, number>();
  for (const lesson of unit.lessons) {
    counts.set(lesson.status, (counts.get(lesson.status) ?? 0) + 1);
  }
  const summary = statuses
    .filter((status) => (counts.get(status) ?? 0) > 0)
    .map((status) => `${counts.get(status)} ${status}`)
    .join(' · ');

  return el(
    'article',
    { class: 'unit' },
    el(
      'header',
      { class: 'unit-head' },
      el('span', { class: 'unit-code' }, unit.code),
      el('h3', null, unit.title),
      el('span', { class: 'unit-count' }, `${unit.lessons.length} دروس`),
      el('span', { class: 'unit-summary' }, summary),
    ),
    el('div', { class: 'lesson-list' }, ...visible.map((lesson) => lessonRow(lesson, statuses))),
  );
}

export async function renderBoard(host: HTMLElement): Promise<void> {
  const board = await api<Board>('/api/board');
  const { meta } = board;
  const filters: Filters = { query: '', track: '', status: '' };

  const listHost = el('div', { class: 'board-list' });

  const draw = (): void => {
    clear(listHost);
    const tracks = new Map<string, UnitWithLessons[]>();
    for (const unit of board.units) {
      if (filters.track && unit.track !== filters.track) continue;
      const list = tracks.get(unit.track) ?? [];
      list.push(unit);
      tracks.set(unit.track, list);
    }

    let shown = 0;
    for (const [track, units] of tracks) {
      const cards = units
        .map((unit) => unitCard(unit, meta.statuses, filters))
        .filter((card): card is HTMLElement => card !== null);
      if (cards.length === 0) continue;
      shown += 1;
      const trackLessons = units.reduce((sum, unit) => sum + unit.lessons.length, 0);
      listHost.append(
        el(
          'section',
          { class: 'track' },
          el(
            'div',
            { class: 'track-head' },
            el('h2', null, track),
            el('span', { class: 'track-count' }, `${trackLessons} درسًا`),
          ),
          el('div', { class: 'units' }, ...cards),
        ),
      );
    }
    if (shown === 0) {
      listHost.append(el('p', { class: 'empty' }, 'لا درس يطابق هذا التصفية.'));
    }
  };

  const statusCards = el(
    'div',
    { class: 'status-cards' },
    el(
      'div',
      { class: 'status-card total' },
      el('span', { class: 'status-value' }, String(meta.totalLessons)),
      el('span', { class: 'status-name' }, 'كل الدروس'),
    ),
    ...meta.statuses.map((status) =>
      el(
        'div',
        { class: `status-card ${statusTone(meta.statuses, status)}` },
        el('span', { class: 'status-value' }, String(meta.counts[status] ?? 0)),
        el('span', { class: 'status-name' }, status),
      ),
    ),
  );

  const search = el('input', {
    class: 'search',
    type: 'search',
    placeholder: 'ابحث برقم الدرس أو عنوانه أو إثباته',
    'aria-label': 'بحث',
    oninput: (event: Event) => {
      filters.query = (event.target as HTMLInputElement).value;
      draw();
    },
  }) as HTMLInputElement;

  const trackSelect = el(
    'select',
    {
      class: 'filter',
      'aria-label': 'المسار',
      onchange: (event: Event) => {
        filters.track = (event.target as HTMLSelectElement).value;
        draw();
      },
    },
    el('option', { value: '' }, 'كل المسارات'),
    ...Array.from(new Set(board.units.map((unit) => unit.track))).map((track) =>
      el('option', { value: track }, track),
    ),
  );

  const statusSelect = el(
    'select',
    {
      class: 'filter',
      'aria-label': 'الحالة',
      onchange: (event: Event) => {
        filters.status = (event.target as HTMLSelectElement).value;
        draw();
      },
    },
    el('option', { value: '' }, 'كل الحالات'),
    ...meta.statuses.map((status) => el('option', { value: status }, status)),
  );

  const reimportButton = el(
    'button',
    {
      class: 'ghost',
      type: 'button',
      onclick: async () => {
        reimportButton.setAttribute('disabled', 'true');
        try {
          const report = await api<ImportReport>('/api/import', { method: 'POST' });
          const changed = report.statusChanges;
          const names = changed.slice(0, 5).map((item) => `الدرس ${item.id} إلى «${item.to}»`);
          toast(
            `استُوردت الخريطة: ${report.lessons} درسًا في ${report.units} فصلًا` +
              (changed.length > 0
                ? ` · أعادت الخريطة حالة ${changed.length} درسًا: ${names.join('، ')}` +
                  (changed.length > 5 ? '، وغيرها' : '')
                : ' · لا حالة تغيّرت'),
          );
          await renderBoard(host);
        } catch (error) {
          toast(error instanceof Error ? error.message : 'فشل الاستيراد', 'error');
          reimportButton.removeAttribute('disabled');
        }
      },
    },
    'أعد استيراد الخريطة',
  );

  const topbar = el(
    'header',
    { class: 'topbar' },
    el(
      'div',
      { class: 'brand' },
      el('span', { class: 'brand-mark' }, 'G'),
      el(
        'div',
        { class: 'brand-text' },
        el('h1', null, 'لوحة إنتاج Gexo Academy'),
        el(
          'p',
          { class: 'brand-meta' },
          `${meta.totalLessons} درسًا · ${meta.totalUnits} فصلًا · ${meta.totalTracks} مسارات · ${meta.store} · استيراد ${timeLabel(meta.importedAt)}`,
        ),
      ),
    ),
    el(
      'div',
      { class: 'topbar-actions' },
      el('code', { class: 'map-path', title: meta.mapPath }, 'خريطة الدروس.csv'),
      reimportButton,
    ),
  );

  const banner = meta.mapChangedOnDisk
    ? el(
        'div',
        { class: 'banner' },
        el('span', null, 'ملف الخريطة تغيّر على القرص بعد آخر استيراد. الحالات المعروضة من النسخة المستوردة.'),
        el('button', { class: 'link', type: 'button', onclick: () => reimportButton.click() }, 'استورد الآن'),
      )
    : null;

  clear(host);
  host.append(topbar);
  if (banner) host.append(banner);
  host.append(
    statusCards,
    el('div', { class: 'filters' }, search, trackSelect, statusSelect),
    listHost,
  );
  draw();
}
