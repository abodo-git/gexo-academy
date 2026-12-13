// بوّابة الباقات: الملف الذي تصدّره لوحة التحكم يجب أن يطابق العقد،
// والسنوي أرخص من 12 شهرًا، وصفر لا يُعرض سعرًا على باقة مدفوعة.
// --built يفحص الصفحة المبنية نفسها في الحالات الثلاث.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const built = process.argv.includes('--built');
const require_ = createRequire(import.meta.url);

const PANEL = join(root, 'data', 'export', 'plans.json');
const SAMPLE = join(root, 'data', 'plans.sample.json');
const state = existsSync(PANEL) ? 'panel' : existsSync(SAMPLE) ? 'sample' : 'none';
const file = state === 'panel' ? PANEL : state === 'sample' ? SAMPLE : null;

const errors = [];

if (file) {
  let data = null;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    errors.push(`الملف ليس JSON صالحًا: ${String(e)}`);
  }
  if (data) {
    const expectSource = state === 'panel' ? 'gexo-academy-panel' : 'sample';
    if (data.schemaVersion !== 1) errors.push('schemaVersion يجب أن تكون 1');
    if (data.source !== expectSource) errors.push(`source «${data.source}» والمتوقّع «${expectSource}»`);
    if (typeof data.generatedAt !== 'string' || Number.isNaN(Date.parse(data.generatedAt))) {
      errors.push('generatedAt ليس وقتًا مقروءًا');
    }
    if (typeof data.generatedAtLabel !== 'string' || data.generatedAtLabel === '') {
      errors.push('generatedAtLabel فارغ: الصفحة تطبع وقت الملف بجانب السعر');
    }
    if (typeof data.currency !== 'string' || data.currency === '') errors.push('currency فارغة');
    if (!data.trial || data.trial.scope !== 'first_unit') errors.push("trial.scope يجب أن تكون 'first_unit'");
    if (data.checksum !== undefined && !/^[0-9a-f]{64}$/i.test(data.checksum)) errors.push('checksum ليس sha256');

    const list = Array.isArray(data.plans) ? data.plans : [];
    const monthly = list.find((p) => p.id === 'monthly');
    const annual = list.find((p) => p.id === 'annual');
    if (!monthly) errors.push('لا باقة شهرية');
    if (!annual) errors.push('لا باقة سنوية');
    for (const p of list) {
      if (!Number.isInteger(p.amountMinor)) errors.push(`amountMinor في ${p.id} ليس عددًا صحيحًا (قرش)`);
      if (p.id !== 'trial' && p.amountMinor === 0) errors.push(`باقة ${p.id} بسعر صفر`);
      if (p.id !== 'trial' && !(p.amountMinor > 0)) errors.push(`باقة ${p.id} بلا سعر موجب`);
      if (!Array.isArray(p.includes)) errors.push(`includes في ${p.id} ليست قائمة`);
      if (!Number.isInteger(p.position)) errors.push(`position في ${p.id} ليس عددًا صحيحًا`);
    }
    if (monthly && annual && annual.amountMinor >= monthly.amountMinor * 12) {
      errors.push(`السنة ${annual.amountMinor} ليست أرخص من 12 شهرًا (${monthly.amountMinor * 12})`);
    }
  }
}

const plansSrc = readFileSync(join(root, 'src', 'data', 'plans.ts'), 'utf8');
const noticeMatch = /SAMPLE_NOTICE\s*=\s*'([^']+)'/.exec(plansSrc);
const noPricesMatch = /NO_PRICES_TITLE\s*=\s*'([^']+)'/.exec(plansSrc);
if (!noticeMatch) errors.push('لا SAMPLE_NOTICE في src/data/plans.ts');
if (!noPricesMatch) errors.push('لا NO_PRICES_TITLE في src/data/plans.ts');

if (built) {
  const page = join(root, 'public', 'subscribe.html');
  const subscribeJs = join(root, 'build', 'pages', 'subscribe.js');
  if (!existsSync(page) || !existsSync(subscribeJs)) {
    errors.push('لا مبنى: شغّل npm run build قبل --built');
  } else {
    const html = readFileSync(page, 'utf8');
    if (state === 'sample' && noticeMatch && !html.includes(noticeMatch[1])) {
      errors.push('الصفحة لا تحمل لوحة «قيم تجريبية» مع أن الملف تجريبي');
    }
    if (state === 'panel' && noticeMatch && html.includes(noticeMatch[1])) {
      errors.push('الصفحة تحمل لوحة «قيم تجريبية» مع أن ملف اللوحة موجود');
    }
    if (state === 'panel' && !/آخر تحديث/.test(html)) errors.push('الصفحة لا تطبع وقت ملف اللوحة بجانب السعر');
    if (/type="(?:tel|number)"|autocomplete="cc-|name="card/i.test(html)) {
      errors.push('في الصفحة حقل بطاقة: لا نموذج دفع وهمي');
    }
    // حالة «لا أسعار»: تُرسم من نفس الوحدة المبنية، وتُفحص نصًّا.
    const { renderSubscribe } = require_(subscribeJs);
    const noPrices = renderSubscribe({ state: 'none', file: null, path: null });
    if (noPricesMatch && !noPrices.includes(noPricesMatch[1])) errors.push('حالة «لا أسعار» لا تقول ذلك');
    if (/\d{2,}\s*(?:ج\.م|EGP|\$)/.test(noPrices)) errors.push('حالة «لا أسعار» تعرض رقمًا');
  }
}

if (errors.length > 0) {
  console.error('✗ بوّابة الباقات:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

const summary =
  state === 'none'
    ? 'لا ملف باقات: الحالة «لا أسعار»'
    : (() => {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        const monthly = data.plans.find((p) => p.id === 'monthly');
        const annual = data.plans.find((p) => p.id === 'annual');
        const save = monthly.amountMinor * 12 - annual.amountMinor;
        return `${state === 'panel' ? 'ملف اللوحة' : 'تجريبي'} · شهري ${monthly.amountMinor} · سنوي ${annual.amountMinor} (قروش) · يوفّر ${save}`;
      })();
console.log(`✓ الباقات: ${summary}${built ? ' · الصفحة المبنية مطابقة' : ''}`);
