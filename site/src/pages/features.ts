import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, num } from '../site/ar';
import { COURSE } from '../data/site';

export function renderFeatures(design: ActiveDesign): string {
  const body = `<div class="wrap">
  <header class="page-head">
    <h1>ماذا تجد في كل درس</h1>
    <p class="lead">الدرس ليس فيديو تشاهده. صفحة تنفّذها، وتخرج منها بشيء تُريه.</p>
  </header>

  <section class="block" aria-labelledby="four-h">
    <h2 id="four-h">أربعة مخرجات من درس واحد</h2>
    <div class="table-wrap">
      <table class="table">
        <caption class="sr-only">المخرجات الأربعة وطول كل واحد ومصدره</caption>
        <thead>
          <tr><th scope="col">المخرج</th><th scope="col">لماذا</th><th scope="col">الطول</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">صفحة الدرس</th><td data-label="لماذا">تنفّذ الدرس وتخرج بإثباته</td><td data-label="الطول">5 إلى 8 دقائق تعلّم، ثم وقت التنفيذ</td></tr>
          <tr><th scope="row">صورة الملخص</th><td data-label="لماذا">تحفظها وترجع إليها</td><td data-label="الطول">صورة واحدة، نحو 40 كلمة</td></tr>
          <tr><th scope="row">فيديو يوتيوب</th><td data-label="لماذا">ترى الخطوات تُنفَّذ على الشاشة</td><td data-label="الطول">4 إلى 8 دقائق</td></tr>
          <tr><th scope="row">مقطع قصير</th><td data-label="لماذا">يعرّف بالدرس ويدعو إلى الفيديو</td><td data-label="الطول">30 إلى 60 ثانية</td></tr>
        </tbody>
      </table>
    </div>
    <p class="note">الصفحة هي الأصل، والبقية تُشتق منها. لا يكتب أحد نصًّا جديدًا للفيديو أو للصورة أو للمقطع.</p>
  </section>

  <section class="block" aria-labelledby="proof-h">
    <h2 id="proof-h">إثبات، لا فهم</h2>
    <p>كل درس ينتهي بشيء تفعله ويمكن أن تُريه: ملف، أو إعداد، أو رسالة، أو تسجيل، أو تصنيف.</p>
    <ul class="bullets">
      <li>لا درس بلا إثبات. إن لم يخرج المتدرب بشيء، فهو ليس درسًا ولا يدخل الخريطة.</li>
      <li>في العنوان والنتيجة: اكتب، فعّل، أرسل، صنّف، سجّل، رتّب. لا «افهم» ولا «تعرّف».</li>
      <li>معيار النجاح ثلاثة أسطر تبدأ بـ«أنجزتها إذا». تقول لك إن كنت أنجزت.</li>
    </ul>
  </section>

  <section class="block" aria-labelledby="phone-h">
    <h2 id="phone-h">تُقرأ على الهاتف أولًا</h2>
    <p>الصفحة تُقرأ على هاتف دون تكبير، من اليمين إلى اليسار، وتعمل دون فيديو. من اتصاله ضعيف يقرأ الدرس كاملًا.</p>
    <ul class="bullets">
      <li>النسخة النصية كاملة، لا ملخصًا للفيديو.</li>
      <li>لا صورة بلا بديل نصي.</li>
      <li>الخطوات أربع أو أقل، وكل واحدة فعل.</li>
    </ul>
  </section>

  <section class="block" aria-labelledby="rules-h">
    <h2 id="rules-h">قواعد الكتابة</h2>
    <p>هذه القواعد تُطبَّق على كل سطر في الأكاديمية، ومنها هذه الصفحة.</p>
    <ul class="bullets">
      <li>جملة قصيرة، وفكرة واحدة. نحو عشر كلمات.</li>
      <li>الأمر المباشر، وتخاطبك بـ«أنت».</li>
      <li>لا نظرية قبل أول فعل. أول شيء تفعله يأتي قبل نهاية الدقيقة الأولى.</li>
      <li>مصطلح واحد في الدرس على الأكثر، ويُشرح بعد أن تجرّب.</li>
      <li>مثال واحد محدد: شخص باسمه ومهنته وتفصيلة صغيرة.</li>
      <li>لا مديح ولا تهويل. لا وعد بنتيجة أكبر مما في الدرس.</li>
      <li>الأرقام غربية دائمًا: 1 و2 و3.</li>
    </ul>
  </section>

  <section class="block" aria-labelledby="fear-h">
    <h2 id="fear-h">«لا أعرف كيف» إجابة صحيحة</h2>
    <p>من يخشى الخطأ يتخطى المهمة، فلا نعرف من أين نبدأ معه. نقولها صريحة حيث يوجد خوف: في الاختبارات والمهام الأولى.</p>
    <p class="note">إن لم تعرف كيف تبدأ مهمة، اكتب: «لا أعرف كيف». هذه إجابة صحيحة.</p>
  </section>

  <section class="block" aria-labelledby="challenge-h">
    <h2 id="challenge-h">تحدّي الفصل</h2>
    <p>${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}، وكل فصل ينتهي بتحدٍّ واحد: مهمة تحتاج قطع الدروس كلها، وتُنفَّذ مرة واحدة.</p>
    <ul class="bullets">
      <li>نجاح أو إعادة بحسب قائمة. لا اختيار من متعدد، ولا درجة.</li>
      <li>عند الإعادة تعرف أي درس تعود إليه.</li>
      <li>المثال يمتد عبر وحدات المسار حيث يمكن، فلا تبدأ من الصفر كل درس.</li>
    </ul>
  </section>

  <section class="block" aria-labelledby="no-h">
    <h2 id="no-h">ما لا تجده هنا</h2>
    <ul class="bullets">
      <li>لا درجة، ولا اختيار من متعدد.</li>
      <li>لا نظرية قبل الفعل، ولا عنوان تنقّل بلا مهارة.</li>
      <li>لا نصّ منقول، ولا مثال معاد صياغته من مصدر آخر.</li>
      <li>لا شيء يوحي بأن جهة خارجية تعتمد الأكاديمية.</li>
    </ul>
  </section>

  <section class="block cta-block" aria-labelledby="go-h">
    <h2 id="go-h">اقرأ الخريطة</h2>
    <p>${esc(num(COURSE.lessons))} درسًا، ولكل واحد عنوان وإثبات. ابدأ من المسار الأول.</p>
    <a class="btn btn-primary" href="map.html">افتح الخريطة</a>
  </section>
</div>`;

  return page({
    title: 'المميزات — Gexo Academy',
    description: 'أربعة مخرجات لكل درس، إثبات يُرى، معيار نجاح، وقراءة على الهاتف دون فيديو. وقواعد الكتابة التي تحكم كل سطر.',
    active: 'features',
    design,
    body,
  });
}
