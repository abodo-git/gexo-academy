/**
 * صفحة إنتاج الوسائط: كل صورة وفيديو يحتاجه كل درس، في موضعه، ببرومبته.
 *
 * صفحة داخلية للفريق، لا للزائر: لا تُربط من تنقّل الموقع ولا من تذييله.
 * تُبنى من ملفات الدروس/الدرس-NN.assets.md نفسها التي يقرأها بناء صفحات الدروس،
 * فلا توجد قائمة وسائط ثانية تنحرف عن الأولى.
 */
import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { num } from '../site/ar';
import type { MediaBrief } from '../data/media';
import { inline, mediaFigure } from './lesson';

export interface MediaPageEntry {
  readonly n: number;
  readonly title: string;
  readonly brief: MediaBrief;
}

function item(item: MediaBrief['items'][number]): string {
  return `<article class="brief-item" id="${esc(item.id)}">
        <h3><code>${esc(item.id)}</code> · ${esc(item.kind)}</h3>
        <dl class="brief-facts">
          <div><dt>الموضع</dt><dd>${esc(item.placement.text)}</dd></div>
          <div><dt>يعلّم</dt><dd>${esc(item.teaches)}</dd></div>
          <div><dt>الحالة</dt><dd>${esc(item.status)}</dd></div>
          <div><dt>النص البديل</dt><dd>${esc(item.alt)}</dd></div>
        </dl>
        ${mediaFigure(item)}
        <h4>البرومبت</h4>
        <div class="prompt">${inline(item.prompt)}</div>
      </article>`;
}

export function renderMediaPage(entries: readonly MediaPageEntry[], design: ActiveDesign): string {
  const house = entries[0]?.brief.house ?? [];
  const total = entries.reduce((sum, entry) => sum + entry.brief.items.length, 0);
  const produced = entries.reduce(
    (sum, entry) => sum + entry.brief.items.filter((entry2) => entry2.built !== null).length,
    0,
  );

  const body = `<div class="wrap">
  <header class="page-head">
    <p class="kicker">صفحة إنتاج داخلية</p>
    <h1>وسائط الدروس</h1>
    <p class="lead">${num(total)} وسيطًا للدروس المكتوبة: ${num(produced)} منها مبني وموضوع في صفحته، والباقي في موضعه بانتظار الإنتاج.</p>
    <p class="note">هذه الصفحة للفريق، لا للزائر: لا تُربط من تنقّل الموقع. مصدرها ملفات <code>الدروس/الدرس-NN.assets.md</code>، وتُبنى مع الموقع، فما يُقرأ هنا هو ما تقرأه الصفحة.</p>
  </header>

  ${
    house.length > 0
      ? `<section class="block">
    <h2>الأسلوب العام</h2>
    <ul class="bullets">${house.map((line) => `<li>${esc(line.replace(/^-\s*/, ''))}</li>`).join('')}</ul>
  </section>`
      : ''
  }

  ${entries
    .map(
      (entry) => `<section class="block brief" id="lesson-${entry.n}">
    <h2>الدرس ${num(entry.n)}: ${esc(entry.title)}</h2>
    <p class="brief-count">${num(entry.brief.items.length)} وسائط.</p>
    ${entry.brief.items.map(item).join('\n    ')}
  </section>`,
    )
    .join('\n  ')}
</div>`;

  return page({
    title: 'وسائط الدروس — صفحة داخلية',
    description: 'كل صورة وفيديو يحتاجه كل درس، مع برومبت إنتاجه.',
    active: null,
    design,
    body,
  });
}
