import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, TRACK_FORMS, num } from '../site/ar';
import { TRACKS } from '../data/map.generated';
import { COURSE, FIRST_UNIT } from '../data/site';
import { availabilityLine } from '../data/availability';

function trackCards(): string {
  return TRACKS.map((track) => {
    const lessons = arCount(track.lessonCount, LESSON_FORMS);
    const chapters = arCount(track.chapters.length, CHAPTER_FORMS);
    return `<li class="card track-card">
        <a href="map.html#track-${esc(track.key)}">
          <span class="track-num">${esc(track.key)}</span>
          <span class="track-name">${esc(track.name)}</span>
          <span class="track-meta">${esc(lessons)} · ${esc(chapters)}</span>
        </a>
      </li>`;
  }).join('\n      ');
}

export function renderHome(design: ActiveDesign): string {
  const availability = availabilityLine();
  const body = `<div class="wrap">
  <section class="hero">
    <p class="kicker">أكاديمية مهارات عملية</p>
    <h1>كل درس ينتهي بشيء تفعله.</h1>
    <p class="lead">${esc(arCount(COURSE.lessons, LESSON_FORMS))} في ${esc(arCount(COURSE.tracks, TRACK_FORMS))} و${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}. كل درس صفحة تُقرأ على الهاتف، وصورة، وفيديو، ومقطع قصير. تنفّذ الخطوات، وتخرج بإثبات تُريه.</p>
    <div class="cta-row">
      <a class="btn btn-primary" href="map.html">افتح الخريطة</a>
      <a class="btn btn-quiet" href="subscribe.html">الوحدة الأولى مجانًا</a>
    </div>
    ${availability ? `<p class="avail">${esc(availability)}</p>` : ''}
  </section>

  <section aria-labelledby="numbers-h" class="block">
    <h2 id="numbers-h" class="sr-only">أرقام الخريطة</h2>
    <ul class="stats">
      <li><b>${num(COURSE.lessons)}</b><span>درسًا</span></li>
      <li><b>${num(COURSE.tracks)}</b><span>مسارات</span></li>
      <li><b>${num(COURSE.chapters)}</b><span>فصلًا</span></li>
      <li><b>4</b><span>مخرجات لكل درس</span></li>
    </ul>
  </section>

  <section class="block" aria-labelledby="how-h">
    <h2 id="how-h">كيف يعمل الدرس</h2>
    <ol class="steps">
      <li><h3>اقرأ الصفحة</h3><p>من 5 إلى 8 دقائق تعلّم، ثم تبدأ التنفيذ.</p></li>
      <li><h3>نفّذ الخطوات</h3><p>أربع خطوات على الأكثر، وكل واحدة فعل.</p></li>
      <li><h3>أرِ إثباتك</h3><p>ملف، أو إعداد، أو رسالة، أو تسجيل، أو تصنيف. شيء يُرى.</p></li>
      <li><h3>اقرأ معيار النجاح</h3><p>ثلاثة أسطر تبدأ بـ«أنجزتها إذا». تقول لك إن كنت أنجزت، لا غير.</p></li>
    </ol>
  </section>

  <section class="block" aria-labelledby="outputs-h">
    <h2 id="outputs-h">أربعة مخرجات من درس واحد</h2>
    <ul class="outputs">
      <li><b>صفحة الدرس</b><span>الأصل. تُقرأ على الهاتف، وتعمل دون فيديو.</span></li>
      <li><b>صورة الملخص</b><span>صورة واحدة، نحو 40 كلمة. تحفظها وترجع إليها.</span></li>
      <li><b>فيديو يوتيوب</b><span>من 4 إلى 8 دقائق. الخطوات تُنفَّذ على الشاشة.</span></li>
      <li><b>مقطع قصير</b><span>من 30 إلى 60 ثانية. يعرّف بالدرس ويدعو إلى الفيديو.</span></li>
    </ul>
    <p class="note">الصفحة هي الأصل. لا يُكتب نصّ جديد للفيديو ولا للصورة: كلها تُشتق من الصفحة.</p>
  </section>

  <section class="block" aria-labelledby="tracks-h">
    <h2 id="tracks-h">المسارات</h2>
    <p>ثمانية مسارات، من أول أداة تستعملها إلى ملف تقدّمك للعمل.</p>
    <ul class="track-grid">
      ${trackCards()}
    </ul>
  </section>

  <section class="block" aria-labelledby="challenge-h">
    <h2 id="challenge-h">تحدّي الفصل</h2>
    <p>كل فصل ينتهي بتحدٍّ واحد: مهمة تحتاج قطع الدروس كلها، وتُنفَّذ مرة واحدة.</p>
    <ul class="bullets">
      <li>نجاح أو إعادة بحسب قائمة. لا اختيار من متعدد، ولا درجة.</li>
      <li>إن أعدت، تعرف إلى أي درس تعود.</li>
      <li>لا درس جديد في آخر الفصل. التحدي هو ما يأتي في آخرها.</li>
    </ul>
  </section>

  <section class="block" aria-labelledby="not-h">
    <h2 id="not-h">ما لا نفعله</h2>
    <ul class="bullets">
      <li>لا نظرية قبل أول فعل. أول شيء تفعله يأتي قبل نهاية الدقيقة الأولى.</li>
      <li>لا مديح ولا تهويل. معيار النجاح هو الذي يقول لك إن كنت أنجزت.</li>
      <li>لا نصّ منقول ولا مثال معاد صياغته. كل درس مكتوب من الصفر.</li>
      <li>لا وعد بنتيجة أكبر مما في الدرس.</li>
    </ul>
  </section>

  <section class="block cta-block" aria-labelledby="trial-h">
    <h2 id="trial-h">جرّب الوحدة الأولى</h2>
    <p>الوحدة الأولى مجانية كاملة: «${esc(FIRST_UNIT.name)}»، ${esc(arCount(FIRST_UNIT.lessons, LESSON_FORMS))}. بعدها تختار شهري أو سنوي.</p>
    <a class="btn btn-primary" href="subscribe.html">اعرف ما في الاشتراك</a>
  </section>
</div>`;

  return page({
    title: `${'Gexo Academy'} — كل درس ينتهي بشيء تفعله`,
    description: `${COURSE.lessons} درسًا في ${COURSE.tracks} مسارات و${COURSE.chapters} فصلًا. كل درس صفحة وصورة وفيديو ومقطع قصير، وينتهي بإثبات تُريه.`,
    active: 'home',
    design,
    body,
  });
}
