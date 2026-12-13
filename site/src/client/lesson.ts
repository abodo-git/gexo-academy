/**
 * صفحة الدرس: تعليم الخطوات، وكتابة الإجابات، ومعيار النجاح.
 *
 * كل شيء هنا يعمل على جهاز المتدرب وحده. الصفحة تُقرأ كاملة بلا جافاسكربت؛
 * وما تضيفه هذه السطور هو أن يبقى ما كتبه بعد إعادة التحميل.
 */
import { countWritten, emptyProgress, readLesson, storageWorks, writeLesson, type LessonProgress } from './progress.js';

const page = document.querySelector<HTMLElement>('[data-lesson-page]');
if (page) start(page);

function start(root: HTMLElement): void {
  const n = Number(root.dataset['lessonPage'] ?? '');
  if (!Number.isFinite(n)) return;

  const stepBoxes = Array.from(root.querySelectorAll<HTMLInputElement>('[data-step]'));
  const answers = Array.from(root.querySelectorAll<HTMLTextAreaElement>('[data-answer]'));
  const noKnow = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-noknow]'));
  const autoBox = root.querySelector<HTMLInputElement>('[data-crit="1"]');
  const sentBox = root.querySelector<HTMLInputElement>('[data-crit="2"]');
  const knowsBox = root.querySelector<HTMLInputElement>('[data-crit="3"]');
  const startInput = root.querySelector<HTMLInputElement>('#start-at');
  const copyButton = root.querySelector<HTMLButtonElement>('#copy');
  const copyState = root.querySelector<HTMLElement>('#copy-state');
  const result = root.querySelector<HTMLElement>('#crit-result');
  const stepsCount = root.querySelector<HTMLElement>('#pp-steps');
  const answersCount = root.querySelector<HTMLElement>('#pp-answers');
  const saved = root.querySelector<HTMLElement>('#pp-saved');

  const total = answers.length;
  const state: LessonProgress = readLesson(n) ?? emptyProgress(total);
  state.total = total;

  /* ---------- الاستعادة ---------- */

  for (const box of stepBoxes) {
    const index = Number(box.dataset['step'] ?? '0');
    box.checked = state.steps.includes(index);
  }
  for (const field of answers) {
    const index = field.dataset['answer'] ?? '';
    field.value = state.answers[index] ?? '';
  }
  if (sentBox) sentBox.checked = state.sent;
  if (knowsBox) knowsBox.checked = state.knows;
  if (startInput) startInput.value = state.start;

  /* ---------- الرسم ---------- */

  function draw(): void {
    const written = countWritten(state.answers);
    state.written = written;
    state.steps = stepBoxes.filter((box) => box.checked).map((box) => Number(box.dataset['step'] ?? '0'));
    state.sent = sentBox?.checked ?? false;
    state.knows = knowsBox?.checked ?? false;
    state.start = startInput?.value.trim() ?? '';
    const answersDone = written === total;
    state.done = answersDone && state.sent && state.knows;

    if (autoBox) autoBox.checked = answersDone;
    if (stepsCount) stepsCount.textContent = `${state.steps.length} من ${stepBoxes.length}`;
    if (answersCount) answersCount.textContent = `${written} من ${total}`;
    if (result) result.textContent = state.done ? 'أنجزت الدرس.' : 'لم يكتمل بعد.';
    if (result) result.classList.toggle('is-done', state.done);

    for (const field of answers) {
      const index = field.dataset['answer'] ?? '';
      const marker = root.querySelector<HTMLElement>(`[data-state="${index}"]`);
      if (marker) marker.textContent = (state.answers[index] ?? '').trim() === '' ? '' : 'مكتوبة';
    }

    writeLesson(n, state);
    if (saved) {
      saved.textContent = storageWorks() ? 'محفوظ في هذا المتصفح.' : 'المتصفح يمنع الحفظ، فلا يبقى ما تكتبه بعد الإغلاق.';
    }
  }

  /* ---------- الأحداث ---------- */

  let timer: number | undefined;
  function saveSoon(): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(draw, 250);
  }

  for (const field of answers) {
    field.addEventListener('input', () => {
      const index = field.dataset['answer'] ?? '';
      state.answers[index] = field.value;
      saveSoon();
    });
  }

  for (const box of stepBoxes) box.addEventListener('change', draw);
  sentBox?.addEventListener('change', draw);
  knowsBox?.addEventListener('change', draw);
  startInput?.addEventListener('input', saveSoon);

  for (const button of noKnow) {
    button.addEventListener('click', () => {
      const index = button.dataset['noknow'] ?? '';
      const field = root.querySelector<HTMLTextAreaElement>(`[data-answer="${index}"]`);
      if (!field) return;
      field.value = 'لا أعرف كيف';
      state.answers[index] = field.value;
      draw();
      field.focus();
    });
  }

  copyButton?.addEventListener('click', () => {
    const lines: string[] = [`إجاباتي في الدرس ${n}: ${root.dataset['lessonTitle'] ?? ''}`, ''];
    for (const task of Array.from(root.querySelectorAll<HTMLElement>('[data-task]'))) {
      const index = task.dataset['task'] ?? '';
      const text = task.dataset['taskText'] ?? '';
      const answer = (state.answers[index] ?? '').trim();
      lines.push(`${index}) ${text}`, `   ${answer === '' ? 'لم أكتب بعد' : answer}`, '');
    }
    const payload = lines.join('\n');
    void copy(payload).then((ok) => {
      if (!copyState) return;
      copyState.textContent = ok
        ? 'نُسخت. الصقها في رسالة إلى من يعطيك البداية.'
        : 'لم يُنسخ. حدّد النص من الصندوق وانسخه بيدك.';
      if (!ok) showFallback(payload);
    });
  });

  function showFallback(payload: string): void {
    const existing = root.querySelector<HTMLTextAreaElement>('#copy-fallback');
    const area = existing ?? document.createElement('textarea');
    area.id = 'copy-fallback';
    area.className = 'copy-fallback';
    area.readOnly = true;
    area.value = payload;
    if (!existing) {
      copyButton?.after(area);
    }
    area.focus();
    area.select();
  }

  window.addEventListener('pagehide', draw);
  draw();
}

async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* يقع إلى الطريقة القديمة */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.insetBlockStart = '-1000px';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
