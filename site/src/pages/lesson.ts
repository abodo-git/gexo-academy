/**
 * صفحة الدرس.
 *
 * النص من الدروس/الدرس-NN.md كما هو، بلا إعادة صياغة: الصفحة تعيد ترتيبه
 * وتضيف عليه ما يجعله منفَّذًا (تعليم الخطوات، وكتابة الإجابات، ومعيار النجاح).
 * الوسائط من الدروس/الدرس-NN.assets.md، في مواضعها المعلنة.
 */
import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { num } from '../site/ar';
import type { LessonDoc } from '../data/lesson';
import type { MediaItem } from '../data/media';
import type { LessonQuestions, Question } from '../data/qa';

export interface LessonNext {
  readonly n: number;
  readonly title: string;
  readonly hasPage: boolean;
}

export interface LessonPageInput {
  readonly lesson: LessonDoc;
  readonly media: readonly MediaItem[];
  readonly questions: LessonQuestions | null;
  readonly next: LessonNext | null;
  readonly design: ActiveDesign;
}

/**
 * سؤال واحد. بلا جافاسكربت يظهر السؤال وخياراته والجواب والتقييم في ترتيب القراءة،
 * ومعها لا يظهر الجواب إلا بعد المحاولة: الفصل بينهما في `.js` و`.no-js` في الورقة.
 */
function questionItem(q: Question, group: 'steps' | 'review', index: number, total: number): string {
  const id = `${group}-${q.n}`;
  const label = group === 'steps' ? `الخطوة ${index} من ${total}` : `السؤال ${index} من ${total}`;
  const right = q.options[q.correct - 1] ?? '';
  return `<li class="qa-item" data-qa-item="${id}" data-group="${group}" data-correct="${q.correct}">
          <p class="qa-n">${esc(label)}</p>
          <p class="qa-q">${inline(q.text)}</p>
          <div class="qa-options" role="radiogroup" aria-label="${esc(label)}">
            ${q.options
              .map(
                (option, i) =>
                  `<label class="qa-opt"><input type="radio" name="qa-${id}" value="${i + 1}"><span>${inline(option)}</span></label>`,
              )
              .join(' ')}
          </div>
          <button type="button" class="qa-check" data-qa-check="${id}">تحقّق</button>
          <div class="qa-feedback" data-qa-feedback="${id}">
            <p class="qa-verdict" data-qa-verdict="${id}"></p>
            <p class="qa-right">الصحيح: ${inline(right)}</p>
            <p class="qa-why">${inline(q.feedback)}</p>
          </div>
          <button type="button" class="qa-next" data-qa-next="${id}">التالي</button>
        </li>`;
}

function questionGroup(
  group: 'steps' | 'review',
  title: string,
  lead: string,
  items: readonly Question[],
  startLabel: string,
): string {
  if (items.length === 0) return '';
  return `<section class="qa" data-qa-group="${group}" id="qa-${group}">
      <h2 class="qa-title">${esc(title)}</h2>
      <p class="qa-lead">${esc(lead)}</p>
      <button type="button" class="qa-start" data-qa-start="${group}">${esc(startLabel)}</button>
      <ol class="qa-list">
        ${items.map((q, i) => questionItem(q, group, i + 1, items.length)).join(' ')}
      </ol>
    </section>`;
}

/** يحوّل **كذا** إلى قويّ و`كذا` إلى شيفرة، ويهرب كل ما سواه. */
export function inline(text: string): string {
  return esc(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`(.+?)`/g, '<code>$1</code>');
}

function paras(lines: readonly string[]): string {
  return lines.map((line) => `<p>${inline(line)}</p>`).join('\n      ');
}

export function mediaFigure(item: MediaItem): string {
  if (item.built) {
    return `<figure class="media media-built" id="${esc(item.id)}">
        <img src="/${esc(item.built)}" alt="${esc(item.alt)}" width="480" height="600" loading="lazy" decoding="async">
        ${item.caption ? `<figcaption>${esc(item.caption)}</figcaption>` : ''}
      </figure>`;
  }
  return `<figure class="media media-slot" id="${esc(item.id)}">
        <p class="slot-kind">${esc(item.kind)}</p>
        <p class="slot-what">${esc(item.appears)}</p>
        <p class="slot-note">لم يُنتج بعد.</p>
      </figure>`;
}

function placed(media: readonly MediaItem[], where: MediaItem['placement']['where'], section: number): string {
  return media
    .filter((item) => item.placement.where === where && item.placement.section === section)
    .map(mediaFigure)
    .join('\n      ');
}

export function renderLesson(input: LessonPageInput): string {
  const { lesson, media, questions, next, design } = input;
  const at = (n: number) => lesson.sections.find((section) => section.n === n);
  const meta = new Map(lesson.meta.map((entry) => [entry.label, entry.value]));

  const steps = at(2)?.items ?? [];
  const tasks = at(4)?.items ?? [];
  const success = at(5);
  const mistake = at(6)?.paras ?? [];

  const stepsHtml = `<ol class="lesson-steps">
        ${steps
          .map(
            (text, index) => `<li>
          <label class="step">
            <input type="checkbox" class="step-box" data-step="${index + 1}">
            <span class="step-text">${inline(text)}</span>
          </label>
        </li>`,
          )
          .join('\n        ')}
      </ol>`;

  const tasksHtml = `<ol class="tasks">
        ${tasks
          .map(
            (text, index) => `<li class="task" data-task="${index + 1}" data-task-text="${esc(text)}" id="task-${index + 1}">
          <p class="task-text"><span class="task-n" aria-hidden="true">${index + 1}</span>${inline(text)}</p>
          <label class="sr-only" for="answer-${index + 1}">إجابة المهمة ${index + 1}</label>
          <textarea class="task-answer" id="answer-${index + 1}" data-answer="${index + 1}" rows="2" placeholder="اكتب إجابتك هنا"></textarea>
          <div class="task-tools">
            <button type="button" class="btn-noknow" data-noknow="${index + 1}">لا أعرف كيف</button>
            <span class="task-state" data-state="${index + 1}"></span>
          </div>
        </li>`,
          )
          .join('\n        ')}
      </ol>`;

  const criterion = `<div class="criterion">
        <p class="crit-lead">${esc(success?.paras[0] ?? lesson.criteriaLead)}</p>
        <ul class="crit-list">
          <li class="crit-row">
            <label class="crit"><input type="checkbox" data-crit="1" disabled><span>${inline(lesson.criteria[0] ?? '')}</span></label>
            <p class="crit-hint">يُعلَّم وحده حين تكتب ست إجابات.</p>
          </li>
          <li class="crit-row">
            <label class="crit"><input type="checkbox" data-crit="2"><span>${inline(lesson.criteria[1] ?? '')}</span></label>
            <button type="button" class="btn btn-quiet btn-copy" id="copy">انسخ الإجابات الست</button>
            <span class="copy-state" id="copy-state" role="status"></span>
          </li>
          <li class="crit-row">
            <label class="crit"><input type="checkbox" data-crit="3"><span>${inline(lesson.criteria[2] ?? '')}</span></label>
            <label class="crit-input-label" for="start-at">المسار والفصل اللذان اقترحا عليك</label>
            <input class="crit-input" id="start-at" type="text" autocomplete="off" placeholder="مثال: شغّل أدواتك، احمِ حساباتك">
          </li>
        </ul>
        <p class="crit-result" id="crit-result" role="status">لم يكتمل بعد.</p>
      </div>`;

  const sectionHtml = (n: number, inner: string): string => {
    const section = at(n);
    if (!section) return '';
    return `${placed(media, 'before', n)}
    <section class="lesson-sec" id="s${n}">
      <h2><span class="sec-n" aria-hidden="true">${n}</span>${esc(section.title)}</h2>
      ${inner}
    </section>
    ${placed(media, 'after', n)}`;
  };

  const body = `<div class="wrap" data-lesson-page="${lesson.n}" data-lesson-title="${esc(lesson.title)}">
  <nav class="crumbs" aria-label="مسار التنقّل">
    <a href="/map.html">الخريطة</a>
    <span aria-hidden="true">/</span>
    <span>الدرس ${num(lesson.n)}</span>
  </nav>

  <header class="page-head lesson-head">
    <p class="kicker">الدرس ${num(lesson.n)}${meta.get('المسار والفصل') ? ` · ${esc(meta.get('المسار والفصل') ?? '')}` : ''}</p>
    <h1>${esc(lesson.title)}</h1>
    <dl class="lesson-meta">
      ${lesson.meta
        .filter((entry) => entry.label !== 'المسار والفصل')
        .map((entry) => `<div><dt>${esc(entry.label)}</dt><dd>${esc(entry.value)}</dd></div>`)
        .join('\n      ')}
    </dl>
    <div class="progress" id="progress">
      <p><span class="pp-k">الخطوات</span> <span id="pp-steps">0 من ${steps.length}</span></p>
      <p><span class="pp-k">الإجابات</span> <span id="pp-answers">0 من ${tasks.length}</span></p>
      <p class="pp-saved" id="pp-saved">يُحفظ في هذا المتصفح وحده.</p>
    </div>
  </header>

  <div class="lesson-body">
    ${sectionHtml(1, paras(at(1)?.paras ?? []))}
    ${sectionHtml(2, stepsHtml)}
    ${sectionHtml(3, paras(at(3)?.paras ?? []))}
    ${
      questions
        ? questionGroup(
            'steps',
            'المثال خطوة خطوة',
            'اقرأ مثال منى، وأجب بعد كل خطوة. الجواب يظهر بعد المحاولة.',
            questions.steps,
            'ابدأ',
          )
        : ''
    }
    ${sectionHtml(4, `${placed(media, 'inside', 4)}${tasksHtml}`)}
    ${sectionHtml(5, criterion)}
    ${sectionHtml(6, paras(mistake))}
  </div>

  ${
    questions
      ? questionGroup(
          'review',
          'أسئلة المراجعة',
          'أسئلة على ما يقوله الدرس. كل جواب مذكور في نصه.',
          questions.review,
          'ابدأ المراجعة',
        )
      : ''
  }

  <div class="lesson-close">
    ${lesson.question ? `<p class="lesson-question"><strong>سؤال الثواني الثلاث:</strong> ${esc(lesson.question)}</p>` : ''}
  </div>

  <nav class="lesson-foot" aria-label="بعد الدرس">
    <a class="btn btn-quiet" href="/map.html">إلى الخريطة</a>
    ${next ? (next.hasPage ? `<a class="btn btn-quiet" href="/lesson/${next.n}/">الدرس ${num(next.n)}: ${esc(next.title)}</a>` : `<span class="next-off">الدرس ${num(next.n)}: ${esc(next.title)} — لم يُكتب بعد.</span>`) : ''}
  </nav>
</div>
<script src="/lesson.js" type="module"></script>`;

  return page({
    title: `الدرس ${lesson.n}: ${lesson.title} — Gexo Academy`,
    description: meta.get('ما تخرج به') ?? lesson.title,
    active: 'map',
    root: '/',
    design,
    body,
  });
}
