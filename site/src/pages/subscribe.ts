import { page } from '../site/layout';
import type { ActiveDesign } from '../design/active';

import { esc } from '../site/html';
import { arCount, LESSON_FORMS, CHAPTER_FORMS, TRACK_FORMS, num } from '../site/ar';
import { COURSE, FIRST_UNIT } from '../data/site';
import { availabilityLine } from '../data/availability';
import {
  SAMPLE_NOTICE,
  NO_PRICES_TEXT,
  NO_PRICES_TITLE,
  annualSaving,
  type Plan,
  type PlansFile,
  type PlansSource,
} from '../data/plans';
import { formatMinor, currencySymbol } from '../data/money';
import { checkoutHref } from '../checkout/provider';

const PERIOD_LABEL: Readonly<Record<Plan['billingPeriod'], string>> = {
  once: 'مرة واحدة',
  month: 'شهر',
  year: 'سنة',
};

function tag(sample: boolean): string {
  return sample ? '<span class="tag tag-sample">تجريبي</span>' : '';
}

function planCard(plan: Plan, file: PlansFile, sample: boolean): string {
  const symbol = currencySymbol(plan.currency || file.currency);
  const free = plan.id === 'trial' || plan.amountMinor === 0;
  const price = free
    ? '<b>مجاني</b>'
    : `<b>${formatMinor(plan.amountMinor)}</b> <span class="plan-currency">${esc(symbol)}</span> <span class="plan-period">/ ${esc(PERIOD_LABEL[plan.billingPeriod])}</span>`;
  const includes = plan.includes.length
    ? `<ul class="plan-includes">${plan.includes.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>`
    : '';
  return `<li class="plan${free ? ' plan-trial' : ''}">
      <p class="plan-name">${esc(plan.name)} ${tag(sample)}</p>
      <p class="plan-price">${price}</p>
      ${includes}
    </li>`;
}

function savingLine(file: PlansFile, sample: boolean): string {
  const saving = annualSaving(file);
  if (!saving) return '';
  const monthly = file.plans.find((p) => p.id === 'monthly');
  const symbol = currencySymbol(monthly?.currency || file.currency);
  const tagFirst = sample ? '<span class="tag tag-sample">تجريبي</span> ' : '';
  return `<p class="saving">${tagFirst}السنوي أرخص من 12 شهرًا بـ ${formatMinor(saving.amountMinor)} ${esc(symbol)}، أي ${num(saving.percent)} بالمئة.</p>`;
}

function stateNotice(source: PlansSource): string {
  if (source.state === 'sample') {
    return `<p class="notice" role="note"><b>قيم تجريبية.</b> ${esc(SAMPLE_NOTICE)}</p>`;
  }
  if (source.state === 'none') {
    return `<div class="notice notice-strong" role="note">
      <p class="notice-title">${esc(NO_PRICES_TITLE)}</p>
      <p>${esc(NO_PRICES_TEXT)}</p>
    </div>`;
  }
  return `<p class="stamp">الأسعار من لوحة التحكم. آخر تحديث: ${esc(source.file?.generatedAtLabel ?? '')}</p>`;
}

function plansSection(source: PlansSource): string {
  if (source.state === 'none' || !source.file) {
    return `<section class="block" aria-labelledby="plans-h">
    <h2 id="plans-h">الخطط</h2>
    <p>ثلاث حالات: تجربة، وشهري، وسنوي. الأسعار لم تُضبط بعد، فلا يُعرض هنا رقم.</p>
    <p class="note">الخطة التي يعرضها الموقع هي التي في ملف اللوحة، لا نسخة ثانية منها.</p>
  </section>`;
  }
  const sample = source.state === 'sample';
  return `<section class="block" aria-labelledby="plans-h">
    <h2 id="plans-h">الخطط</h2>
    <ul class="plans">
      ${source.file.plans.map((p) => planCard(p, source.file as PlansFile, sample)).join('\n      ')}
    </ul>
    ${savingLine(source.file, sample)}
  </section>`;
}

function trialEnd(source: PlansSource): string {
  const note = source.file?.trial.note;
  return `<section class="block" aria-labelledby="end-h">
    <h2 id="end-h">ماذا يحدث في نهاية التجربة</h2>
    ${note ? `<p>${esc(note)}</p>` : ''}
    <p>التجربة هي الوحدة الأولى كاملة: «${esc(FIRST_UNIT.name)}»، ${esc(arCount(FIRST_UNIT.lessons, LESSON_FORMS))}. تنتهي عند آخر درس فيها.</p>
    <ul class="bullets">
      <li>بعد آخر درس في الوحدة، تختار شهري أو سنوي، أو تتوقف.</li>
      <li>لا تجربة على بقية المسارات: المجاني هو الوحدة الأولى، وهناك ينتهي.</li>
      <li>لا شيء يُخصم منك على هذه الصفحة.</li>
    </ul>
  </section>`;
}

function checkoutBlock(file: PlansFile | null): string {
  const annual = file?.plans.find((p) => p.id === 'annual');
  const href =
    checkoutHref && annual
      ? checkoutHref({ planId: annual.id, amountMinor: annual.amountMinor, currencyCode: annual.currency })
      : null;
  if (href) {
    return `<a class="btn btn-primary" href="${esc(href)}">اذهب إلى الدفع</a>
    <p class="note">الدفع يتم عند مزوّد الدفع، لا على هذا الموقع.</p>`;
  }
  return `<button type="button" class="btn btn-primary" disabled aria-describedby="seam-note">الدفع لم يُوصَل بعد</button>
    <p class="note" id="seam-note">مزوّد الدفع لم يُختر بعد. لا نموذج بطاقة هنا، ولا شيء يُخصم. حين يُختار، يُوصَل في هذا الموضع وحده.</p>`;
}

export function renderSubscribe(source: PlansSource, design: ActiveDesign): string {
  const availability = availabilityLine();

  const body = `<div class="wrap">
  <header class="page-head">
    <h1>الاشتراك</h1>
    <p class="lead">الوحدة الأولى مجانية كاملة. بعدها شهري، أو سنوي وهو أرخص من 12 شهرًا.</p>
  </header>

  ${stateNotice(source)}

  <section class="block" aria-labelledby="includes-h">
    <h2 id="includes-h">ماذا يشمل الاشتراك</h2>
    <ul class="bullets">
      <li>${esc(arCount(COURSE.lessons, LESSON_FORMS))} في ${esc(arCount(COURSE.tracks, TRACK_FORMS))} و${esc(arCount(COURSE.chapters, CHAPTER_FORMS))}، مع إثبات كل درس.</li>
      <li>أربعة مخرجات لكل درس: الصفحة، وصورة الملخص، وفيديو يوتيوب، ومقطع قصير.</li>
      <li>تحدّي واحد في آخر كل فصل: نجاح أو إعادة بحسب قائمة، بلا درجة.</li>
      <li>معيار نجاح لكل درس، ثلاثة أسطر تبدأ بـ«أنجزتها إذا».</li>
      <li>قراءة على الهاتف دون تكبير، وتعمل دون فيديو.</li>
    </ul>
    ${availability ? `<p class="avail">${esc(availability)}</p>` : ''}
  </section>

  ${plansSection(source)}

  ${trialEnd(source)}

  <section class="block seam" aria-labelledby="pay-h">
    <h2 id="pay-h">الدفع</h2>
    ${checkoutBlock(source.file)}
  </section>

  <section class="block" aria-labelledby="login-h">
    <h2 id="login-h">الحساب</h2>
    <p>لا تسجيل دخول على هذا الموقع بعد. الصفحة تعرض ما في الاشتراك وسعره؛ والدخول إلى الدروس يحتاج حسابًا لم يُبنَ.</p>
  </section>
</div>`;

  return page({
    title: 'الاشتراك — Gexo Academy',
    description: `الوحدة الأولى مجانية كاملة. بعدها اشتراك شهري أو سنوي أرخص من 12 شهرًا. ${COURSE.lessons} درسًا في ${COURSE.tracks} مسارات.`,
    active: 'subscribe',
    design,
    body,
  });
}
