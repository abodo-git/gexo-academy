import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, TRACK_FORMS, num } from '../site/ar';
import { TRACKS } from '../data/map.generated';
import { COURSE } from '../data/site';
import { availabilityLine } from '../data/availability';

/**
 * صفّ الدرس. الدرس المكتوب وحده له صفحة ورابط، وما لم يُكتب بعد يبقى نصًّا:
 * رابط إلى صفحة غير موجودة أسوأ من لا رابط.
 */
function lessonRow(n: number, title: string, outcome: string, hasPage: boolean): string {
  const href = hasPage ? `/lesson/${n}/` : null;
  const heading = href
    ? `<a href="${href}">${esc(title)}</a>`
    : esc(title);
  return `<li class="lesson" data-lesson data-n="${n}"${href ? ` data-page="${href}"` : ''} data-search="${esc(`${title} ${outcome}`)}">
          <span class="num" aria-hidden="true">${num(n)}</span>
          <div class="lesson-body">
            <p class="lesson-title"><span class="sr-only">الدرس ${num(n)}: </span>${heading}</p>
            <p class="lesson-out">${esc(outcome)}</p>
            ${href ? '<p class="lesson-progress" data-progress hidden></p>' : ''}
          </div>
        </li>`;
}

function challenge(text: string): string {
  return `<p class="challenge"><span class="challenge-label">تحدّي الفصل</span> ${esc(text)}</p>`;
}

function trackSection(trackIndex: number, pages: ReadonlySet<number>): string {
  const track = TRACKS[trackIndex];
  if (!track) return '';
  const chapters = track.chapters;
  const trackLevel = chapters.length === 1 && chapters[0] !== undefined && chapters[0].isTrackLevel;

  let inner: string;
  if (trackLevel) {
    const only = chapters[0];
    if (!only) return '';
    inner = `<div class="chapter chapter-flat" data-chapter>
        <ol class="lessons">
          ${only.lessons.map((l) => lessonRow(l.n, l.title, l.outcome, pages.has(l.n))).join('\n          ')}
        </ol>
        ${only.challenge ? challenge(only.challenge) : ''}
      </div>`;
  } else {
    inner = chapters
      .map((chapter, i) => {
        const open = i === 0 ? ' open' : '';
        return `<details class="chapter" data-chapter${open}>
        <summary>
          <svg class="chev" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="M2 4.5 6 8.5 10 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span class="ch-key">${esc(chapter.key)}</span>
          <span class="ch-name">${esc(chapter.label)}</span>
          <span class="ch-count">${esc(arCount(chapter.lessons.length, LESSON_FORMS))}</span>
        </summary>
        <ol class="lessons">
          ${chapter.lessons.map((l) => lessonRow(l.n, l.title, l.outcome, pages.has(l.n))).join('\n          ')}
        </ol>
        ${chapter.challenge ? challenge(chapter.challenge) : ''}
      </details>`;
      })
      .join('\n      ');
  }

  return `<section class="track" id="track-${esc(track.key)}" data-track-section data-track="${esc(track.key)}" aria-labelledby="track-${esc(track.key)}-h">
    <div class="track-head">
      <h2 id="track-${esc(track.key)}-h"><span class="track-key">${esc(track.key)}</span> ${esc(track.name)}</h2>
      <p class="meta">${esc(arCount(track.lessonCount, LESSON_FORMS))} · ${esc(arCount(chapters.length, CHAPTER_FORMS))}</p>
    </div>
    ${inner}
  </section>`;
}

export function renderMapPage(pages: ReadonlySet<number>, design: ActiveDesign): string {
  const availability = availabilityLine();
  const chips = TRACKS.map(
    (t) => `<button type="button" class="chip" data-track="${esc(t.key)}" aria-pressed="false">${esc(t.name)}</button>`,
  ).join('\n        ');

  const body = `<div class="wrap">
  <header class="page-head">
    <h1>خريطة الدورات</h1>
    <p class="lead">${esc(arCount(COURSE.lessons, LESSON_FORMS))} في ${esc(arCount(COURSE.tracks, TRACK_FORMS))} و${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}. ابحث بكلمة، أو اختر مسارًا، ثم افتح الفصل.</p>
    ${availability ? `<p class="avail">${esc(availability)}</p>` : ''}
  </header>

  <div class="controls">
    <label class="sr-only" for="q">ابحث في الدروس</label>
    <input id="q" type="search" inputmode="search" autocomplete="off" placeholder="كلمة في عنوان الدرس أو إثباته">
    <div class="chips" role="group" aria-label="تصفية بالمسار">
      <button type="button" class="chip" data-track="all" aria-pressed="true">الكل</button>
        ${chips}
    </div>
    <p class="count" id="count" aria-live="polite">${esc(arCount(COURSE.lessons, LESSON_FORMS))}</p>
  </div>

  <div class="map">
    ${TRACKS.map((_, i) => trackSection(i, pages)).join('\n    ')}
  </div>

  <p class="empty" id="empty" hidden>لا درس بهذه الكلمة. جرّب كلمة أقصر.</p>

  <p class="note map-note">الخريطة هي الأصل: كل درس فيها له عنوان وإثبات. إن تغيّر عنوان أو إثبات، يتغيّر في الخريطة أولًا.</p>
</div>
<script src="map.js" type="module"></script>`;

  return page({
    title: 'خريطة الدورات — Gexo Academy',
    description: `الخريطة كاملة: ${COURSE.lessons} درسًا في ${COURSE.tracks} مسارات و${COURSE.chapters} فصلًا، مع إثبات كل درس وتحدّي كل فصل.`,
    active: 'map',
    design,
    body,
  });
}
