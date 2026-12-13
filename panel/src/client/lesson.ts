/** محرّر الدرس: نص الدرس، حالته، ومخرجاته الأربعة كصفوف مستقلة. */
import { api, clear, el, timeLabel, toast } from './dom.js';
import { renderMarkdown } from './markdown.js';
import { OUTPUT_GATE, OUTPUT_KINDS, OUTPUT_LABEL, SHARED_GATES } from '../shared/labels.js';
import type { LessonDetail, OutputKind, OutputRow } from '../shared/types.js';

export async function renderLesson(host: HTMLElement, id: string): Promise<() => void> {
  const detail = await api<LessonDetail>(`/api/lesson/${encodeURIComponent(id)}`);
  const { meta } = detail;
  const lesson = detail.lesson;
  let outputs = detail.outputs;
  let savedBody = lesson.body;
  let dirty = false;

  const warnBeforeUnload = (event: BeforeUnloadEvent): void => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  };
  window.addEventListener('beforeunload', warnBeforeUnload);

  const statusChip = el(
    'span',
    {
      class: `chip s${Math.max(0, meta.statuses.indexOf(lesson.status))}`,
    },
    lesson.status,
  );

  const savedLabel = el('span', { class: 'saved' }, `آخر حفظ: ${timeLabel(lesson.updatedAt)}`);

  const statusSelect = el(
    'select',
    {
      class: 'status-select',
      'aria-label': 'حالة الدرس',
      onchange: async (event: Event) => {
        const value = (event.target as HTMLSelectElement).value;
        try {
          const updated = await api<LessonDetail>(`/api/lesson/${encodeURIComponent(id)}`, {
            method: 'POST',
            body: JSON.stringify({ status: value }),
          });
          lesson.status = updated.lesson.status;
          statusChip.textContent = updated.lesson.status;
          statusChip.className = `chip s${Math.max(0, meta.statuses.indexOf(updated.lesson.status))}`;
          savedLabel.textContent = `آخر حفظ: ${timeLabel(updated.lesson.updatedAt)}`;
          toast(`حالة الدرس الآن: ${updated.lesson.status}`);
        } catch (error) {
          toast(error instanceof Error ? error.message : 'لم تُحفظ الحالة', 'error');
          (event.target as HTMLSelectElement).value = lesson.status;
        }
      },
    },
    ...meta.statuses.map((status) =>
      el('option', { value: status, ...(status === lesson.status ? { selected: 'selected' } : {}) }, status),
    ),
  ) as HTMLSelectElement;

  const textarea = el('textarea', {
    class: 'body-input',
    dir: 'rtl',
    spellcheck: 'false',
    placeholder: 'اكتب نص الدرس هنا بقالب الدروس/القالب.md: موقف، وخطوات، ومثال محلول، وجرّب أنت، ومعيار النجاح، وخطأ شائع.',
  }) as HTMLTextAreaElement;
  textarea.value = lesson.body;

  const preview = el('div', { class: 'body-preview hidden' });

  const saveButton = el(
    'button',
    { class: 'primary', type: 'button', disabled: 'true', onclick: () => void saveBody() },
    'احفظ النص',
  ) as HTMLButtonElement;

  const charCount = el('span', { class: 'char-count' }, `${lesson.body.length} حرفًا`);

  const setDirty = (value: boolean): void => {
    dirty = value;
    saveButton.toggleAttribute('disabled', !dirty);
    saveButton.textContent = dirty ? 'احفظ النص' : 'محفوظ';
  };

  const saveBody = async (): Promise<void> => {
    if (!dirty) return;
    try {
      const updated = await api<LessonDetail>(`/api/lesson/${encodeURIComponent(id)}`, {
        method: 'POST',
        body: JSON.stringify({ body: textarea.value }),
      });
      savedBody = updated.lesson.body;
      savedLabel.textContent = `آخر حفظ: ${timeLabel(updated.lesson.updatedAt)}`;
      setDirty(false);
      toast('حُفظ نص الدرس');
      if (!preview.classList.contains('hidden')) {
        preview.innerHTML = renderMarkdown(savedBody);
      }
    } catch (error) {
      toast(error instanceof Error ? error.message : 'لم يُحفظ النص', 'error');
    }
  };

  textarea.addEventListener('input', () => {
    charCount.textContent = `${textarea.value.length} حرفًا`;
    setDirty(textarea.value !== savedBody);
  });
  textarea.addEventListener('keydown', (event: KeyboardEvent) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      void saveBody();
    }
  });

  const previewButton = el(
    'button',
    {
      class: 'ghost small',
      type: 'button',
      onclick: () => {
        const showingPreview = preview.classList.contains('hidden');
        if (showingPreview) {
          preview.innerHTML = renderMarkdown(textarea.value);
          preview.classList.remove('hidden');
          textarea.classList.add('hidden');
          previewButton.textContent = 'عد إلى التحرير';
        } else {
          preview.classList.add('hidden');
          textarea.classList.remove('hidden');
          previewButton.textContent = 'معاينة';
        }
      },
    },
    'معاينة',
  );

  /* ------------------------------ المخرجات ------------------------------ */

  const outputRows = el('div', { class: 'output-rows' });

  const drawOutputs = (): void => {
    clear(outputRows);
    for (const kind of OUTPUT_KINDS) {
      const row = outputs.find((item) => item.kind === kind);
      if (!row) continue;
      outputRows.append(outputRow(row, kind));
    }
  };

  const outputRow = (row: OutputRow, kind: OutputKind): HTMLElement => {
    const notes = el('input', {
      class: 'notes-input',
      type: 'text',
      placeholder: 'ملاحظة قصيرة: ما ينقص هذا المخرج',
      value: row.notes,
    }) as HTMLInputElement;
    const link = el('input', {
      class: 'link-input',
      type: 'text',
      dir: 'ltr',
      placeholder: 'رابط الملف أو الفيديو إن وُجد',
      value: row.link,
    }) as HTMLInputElement;

    const rowSave = el(
      'button',
      { class: 'ghost small', type: 'button', disabled: 'true' },
      'احفظ',
    ) as HTMLButtonElement;

    const markDirty = (): void => {
      rowSave.toggleAttribute(
        'disabled',
        notes.value === row.notes && link.value === row.link,
      );
    };
    notes.addEventListener('input', markDirty);
    link.addEventListener('input', markDirty);

    const commit = async (patch: { status?: string; notes?: string; link?: string }): Promise<void> => {
      try {
        const updated = await api<LessonDetail>(
          `/api/lesson/${encodeURIComponent(id)}/outputs/${kind}`,
          { method: 'POST', body: JSON.stringify(patch) },
        );
        outputs = updated.outputs;
        const fresh = outputs.find((item) => item.kind === kind);
        if (fresh) {
          row.notes = fresh.notes;
          row.link = fresh.link;
          row.status = fresh.status;
          row.updatedAt = fresh.updatedAt;
          stamp.textContent = timeLabel(fresh.updatedAt);
        }
        rowSave.toggleAttribute('disabled', true);
        toast(`حُفظ: ${OUTPUT_LABEL[kind]}`);
      } catch (error) {
        toast(error instanceof Error ? error.message : 'لم يُحفظ المخرج', 'error');
      }
    };

    const statusSelectOutput = el(
      'select',
      {
        class: 'status-select small',
        'aria-label': `حالة ${OUTPUT_LABEL[kind]}`,
        onchange: (event: Event) => {
          void commit({ status: (event.target as HTMLSelectElement).value });
        },
      },
      ...meta.statuses.map((status) =>
        el('option', { value: status, ...(status === row.status ? { selected: 'selected' } : {}) }, status),
      ),
    );

    rowSave.addEventListener('click', () => {
      void commit({ notes: notes.value, link: link.value });
    });

    const stamp = el('span', { class: 'stamp' }, timeLabel(row.updatedAt));

    return el(
      'div',
      { class: 'output-row' },
      el(
        'div',
        { class: 'output-id' },
        el('span', { class: 'output-name' }, OUTPUT_LABEL[kind]),
        el('span', { class: 'output-gate' }, row.gate || OUTPUT_GATE[kind]),
      ),
      el('div', { class: 'output-controls' }, statusSelectOutput),
      el('div', { class: 'output-fields' }, notes, link),
      el('div', { class: 'output-actions' }, rowSave, stamp),
    );
  };

  drawOutputs();

  /* ------------------------------ التخطيط ------------------------------ */

  const backLink = el(
    'a',
    {
      class: 'back',
      href: '#/board',
      onclick: (event: Event) => {
        if (dirty && !window.confirm('في نص غير محفوظ. أتتركه وتخرج؟')) {
          event.preventDefault();
        }
      },
    },
    '→ كل الدروس',
  );

  const header = el(
    'header',
    { class: 'lesson-head' },
    backLink,
    el(
      'div',
      { class: 'lesson-title-block' },
      el('span', { class: 'lesson-number' }, `الدرس ${lesson.number}`),
      el('h1', null, lesson.title),
      el(
        'p',
        { class: 'lesson-crumbs' },
        `${lesson.track} · الفصل ${lesson.unitCode} ${lesson.unitTitle}`,
      ),
    ),
    el('div', { class: 'lesson-status' }, statusChip, statusSelect),
  );

  const bodyCard = el(
    'section',
    { class: 'card' },
    el(
      'div',
      { class: 'card-head' },
      el('h2', null, 'نص الدرس'),
      el('div', { class: 'card-actions' }, previewButton, charCount),
    ),
    lesson.bodySource
      ? el(
          'p',
          { class: 'hint' },
          `النص في ${lesson.bodySource} داخل المستودع. زرّ الحفظ يكتب في هذا الملف، والموقع يُبنى منه. لا نسخة ثانية للنص.`,
        )
      : null,
    textarea,
    preview,
    el('div', { class: 'card-foot' }, savedLabel, saveButton),
  );

  const outputsCard = el(
    'section',
    { class: 'card' },
    el(
      'div',
      { class: 'card-head' },
      el('h2', null, 'المخرجات الأربعة'),
      el('span', { class: 'hint' }, 'كل مخرج صفّ بحالته وبوابته'),
    ),
    outputRows,
  );

  const side = el(
    'aside',
    { class: 'side' },
    el(
      'section',
      { class: 'card tight' },
      el('h2', null, 'ما تخرج به'),
      el('p', { class: 'outcome' }, lesson.outcome),
      el(
        'p',
        { class: 'hint' },
        'العنوان والإثبات يُعدَّلان في الخريطة أولًا (الوحدات/خريطة-الدروس.csv)، ثم هنا. اللوحة تعرضهما ولا تكتبهما.',
      ),
    ),
    el(
      'section',
      { class: 'card tight' },
      el('h2', null, 'البوابات'),
      el(
        'ul',
        { class: 'gate-list' },
        ...SHARED_GATES.map((gate) => el('li', null, gate, el('span', { class: 'gate-note' }, 'كل المخرجات'))),
        ...OUTPUT_KINDS.map((kind) =>
          el('li', null, OUTPUT_GATE[kind], el('span', { class: 'gate-note' }, OUTPUT_LABEL[kind])),
        ),
      ),
      el('p', { class: 'hint' }, 'لا واحدة من هذه البوابات تُغلق هنا بعد؛ الشريحة الأولى تسجّل الحالة فقط.'),
    ),
  );

  clear(host);
  host.append(
    header,
    el('div', { class: 'lesson-layout' }, el('div', { class: 'main-col' }, bodyCard, outputsCard), side),
  );

  return () => {
    window.removeEventListener('beforeunload', warnBeforeUnload);
  };
}
