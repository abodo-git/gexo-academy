/**
 * مراجعة الاستيراد قبل تنفيذه.
 *
 * القاعدة: الخريطة أصل لما تكون عليه الدروس (عنوان، إثبات، مسار، فصل)،
 * واللوحة بعد أول استيراد أصل لما وصلت إليه الحالة. لذلك تُعرض الحالات
 * المختلفة أولًا، ويبقى الافتراضي أن تبقى حالة اللوحة.
 */
import { api, el, toast } from './dom.js';
import { statusTone } from '../shared/labels.js';
import type { ImportPreview, ImportReport } from '../shared/types.js';

export async function openImportDialog(onDone: () => void): Promise<void> {
  let preview: ImportPreview;
  try {
    preview = await api<ImportPreview>('/api/import/preview');
  } catch (error) {
    toast(error instanceof Error ? error.message : 'تعذّرت قراءة الخريطة', 'error');
    return;
  }

  if (!preview.hasChanges) {
    toast('لا شيء تغيّر في الخريطة: لا درس جديد، ولا عنوان، ولا حالة.');
    return;
  }

  const taken = new Set<string>();
  const close = (): void => {
    overlay.remove();
    document.removeEventListener('keydown', onKey);
  };
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') close();
  };

  const conflictRows = preview.statusConflicts.map((conflict) => {
    const checkbox = el('input', { type: 'checkbox', id: `take-${conflict.id}` }) as HTMLInputElement;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) taken.add(conflict.id);
      else taken.delete(conflict.id);
      updateFooter();
    });
    return el(
      'tr',
      null,
      el('td', { class: 'num' }, String(conflict.number)),
      el('td', { class: 'conflict-title' }, conflict.title),
      el('td', null, el('span', { class: `chip ${statusTone(preview.statuses, conflict.local)}` }, conflict.local)),
      el('td', null, el('span', { class: `chip ${statusTone(preview.statuses, conflict.map)}` }, conflict.map)),
      el(
        'td',
        { class: 'take-cell' },
        checkbox,
        el('label', { for: `take-${conflict.id}` }, 'خذ من الخريطة'),
      ),
    );
  });

  const footerNote = el('span', { class: 'hint' }, '');

  const updateFooter = (): void => {
    if (taken.size === 0) {
      footerNote.textContent = 'الافتراضي: تبقى حالة اللوحة لكل درس. لم تختر أخذ حالة أي درس من الخريطة.';
    } else {
      footerNote.textContent = `ستأخذ ${taken.size} من الدروس حالتها من الخريطة، والبقية تبقى على حالة اللوحة.`;
    }
  };
  updateFooter();

  const confirmButton = el(
    'button',
    {
      class: 'primary',
      type: 'button',
      onclick: async () => {
        confirmButton.setAttribute('disabled', 'true');
        try {
          const report = await api<ImportReport>('/api/import', {
            method: 'POST',
            body: JSON.stringify({ takeMapStatus: [...taken] }),
          });
          close();
          const parts = [`استُوردت الخريطة: ${report.lessons} درسًا في ${report.units} فصلًا`];
          if (report.statusChanges.length > 0) {
            parts.push(`أُخذت حالة ${report.statusChanges.length} درسًا من الخريطة`);
          }
          if (report.keptLocal > 0) {
            parts.push(`بقيت حالة ${report.keptLocal} درسًا كما في اللوحة`);
          }
          if (report.newStatuses.length > 0) {
            parts.push(`مفردات جديدة: ${report.newStatuses.join('، ')}`);
          }
          toast(parts.join(' · '));
          onDone();
        } catch (error) {
          toast(error instanceof Error ? error.message : 'فشل الاستيراد', 'error');
          confirmButton.removeAttribute('disabled');
        }
      },
    },
    'أكمل الاستيراد',
  );

  const sections: HTMLElement[] = [];

  if (preview.newStatuses.length > 0) {
    sections.push(
      el(
        'div',
        { class: 'modal-note' },
        el('strong', null, 'مفردات جديدة من الخريطة: '),
        preview.newStatuses.join('، '),
        ' — تُضاف إلى قوائم الحالة، ولا يُرفض شيء.',
      ),
    );
  }

  if (preview.statusConflicts.length > 0) {
    sections.push(
      el(
        'section',
        { class: 'modal-section' },
        el('h3', null, `حالات مختلفة بين اللوحة والخريطة (${preview.statusConflicts.length})`),
        el(
          'p',
          { class: 'hint' },
          'اللوحة أصل الحالة بعد أول استيراد. علّم الدرس الذي تريد أن تأخذ حالته من الخريطة.',
        ),
        el(
          'table',
          { class: 'conflict-table' },
          el(
            'thead',
            null,
            el(
              'tr',
              null,
              el('th', null, 'الدرس'),
              el('th', null, 'العنوان'),
              el('th', null, 'حالة اللوحة'),
              el('th', null, 'حالة الخريطة'),
              el('th', null, 'القرار'),
            ),
          ),
          el('tbody', null, ...conflictRows),
        ),
      ),
    );
  }

  if (preview.metadataChanges.length > 0) {
    sections.push(
      el(
        'section',
        { class: 'modal-section' },
        el('h3', null, `عنوان أو إثبات أو مسار تغيّر في الخريطة (${preview.metadataChanges.length})`),
        el('p', { class: 'hint' }, 'هذه تُطبَّق دائمًا: الخريطة أصل لما تكون عليه الدروس.'),
        el(
          'ul',
          { class: 'modal-list' },
          ...preview.metadataChanges.map((change) =>
            el('li', null, `الدرس ${change.number}: ${change.title}`, el('span', { class: 'stamp' }, change.fields.join('، '))),
          ),
        ),
      ),
    );
  }

  if (preview.added.length > 0) {
    sections.push(
      el(
        'section',
        { class: 'modal-section' },
        el('h3', null, `دروس جديدة ستُضاف (${preview.added.length})`),
        el(
          'ul',
          { class: 'modal-list' },
          ...preview.added.map((lesson) =>
            el('li', null, `الدرس ${lesson.number}: ${lesson.title}`, el('span', { class: 'stamp' }, lesson.status)),
          ),
        ),
      ),
    );
  }

  if (preview.removed.length > 0) {
    sections.push(
      el(
        'section',
        { class: 'modal-section' },
        el('h3', null, `في اللوحة وليست في الخريطة (${preview.removed.length})`),
        el('p', { class: 'hint' }, 'لا يُحذف منها شيء. تبقى كما هي حتى تقرر.'),
        el(
          'ul',
          { class: 'modal-list' },
          ...preview.removed.map((lesson) => el('li', null, `الدرس ${lesson.number}: ${lesson.title}`)),
        ),
      ),
    );
  }

  const modal = el(
    'div',
    { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'مراجعة الاستيراد' },
    el(
      'header',
      { class: 'modal-head' },
      el('h2', null, 'مراجعة الاستيراد'),
      el('button', { class: 'ghost small', type: 'button', onclick: close, 'aria-label': 'إغلاق' }, '×'),
    ),
    el(
      'p',
      { class: 'modal-summary' },
      `الخريطة: ${preview.mapLessons} درسًا في ${preview.mapUnits} فصلًا · ` +
        `جديد ${preview.added.length} · تغيّر عنوانه أو إثباته ${preview.metadataChanges.length} · ` +
        `حالة مختلفة ${preview.statusConflicts.length}`,
    ),
    el('div', { class: 'modal-body' }, ...sections),
    el(
      'footer',
      { class: 'modal-foot' },
      footerNote,
      el(
        'div',
        { class: 'modal-actions' },
        el('button', { class: 'ghost', type: 'button', onclick: close }, 'ألغِ'),
        confirmButton,
      ),
    ),
  );

  const overlay = el('div', { class: 'overlay', onclick: (event: Event) => {
    if (event.target === overlay) close();
  } }, modal);

  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
}
