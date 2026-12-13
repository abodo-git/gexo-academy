// Gate: the plans file the panel exports must match the contract, the annual plan
// must be cheaper than twelve months, and a zero price is never shown as a price.
// --built checks the built page itself in all three states.
// Console output is English on purpose: the Windows console mangles Arabic.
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
    errors.push(`not valid JSON: ${String(e)}`);
  }
  if (data) {
    const expectSource = state === 'panel' ? 'gexo-academy-panel' : 'sample';
    if (data.schemaVersion !== 1) errors.push('schemaVersion must be 1');
    if (data.source !== expectSource) errors.push(`source "${data.source}", expected "${expectSource}"`);
    if (typeof data.generatedAt !== 'string' || Number.isNaN(Date.parse(data.generatedAt))) {
      errors.push('generatedAt is not a readable time');
    }
    if (typeof data.generatedAtLabel !== 'string' || data.generatedAtLabel === '') {
      errors.push('generatedAtLabel is empty: the page prints the file time next to the price');
    }
    if (typeof data.currency !== 'string' || data.currency === '') errors.push('currency is empty');
    if (!data.trial || data.trial.scope !== 'first_unit') errors.push("trial.scope must be 'first_unit'");
    if (data.checksum !== undefined && !/^[0-9a-f]{64}$/i.test(data.checksum)) errors.push('checksum is not sha256');

    const list = Array.isArray(data.plans) ? data.plans : [];
    const monthly = list.find((p) => p.id === 'monthly');
    const annual = list.find((p) => p.id === 'annual');
    if (!monthly) errors.push('no monthly plan');
    if (!annual) errors.push('no annual plan');
    for (const p of list) {
      if (!Number.isInteger(p.amountMinor)) errors.push(`amountMinor in ${p.id} is not an integer (piastres)`);
      if (p.id !== 'trial' && p.amountMinor === 0) errors.push(`plan ${p.id} has a zero price`);
      if (p.id !== 'trial' && !(p.amountMinor > 0)) errors.push(`plan ${p.id} has no positive price`);
      if (!Array.isArray(p.includes)) errors.push(`includes in ${p.id} is not a list`);
      if (!Number.isInteger(p.position)) errors.push(`position in ${p.id} is not an integer`);
    }
    if (monthly && annual && annual.amountMinor >= monthly.amountMinor * 12) {
      errors.push(`annual ${annual.amountMinor} is not cheaper than 12 months (${monthly.amountMinor * 12})`);
    }
  }
}

const plansSrc = readFileSync(join(root, 'src', 'data', 'plans.ts'), 'utf8');
const noticeMatch = /SAMPLE_NOTICE\s*=\s*'([^']+)'/.exec(plansSrc);
const noPricesMatch = /NO_PRICES_TITLE\s*=\s*'([^']+)'/.exec(plansSrc);
if (!noticeMatch) errors.push('no SAMPLE_NOTICE in src/data/plans.ts');
if (!noPricesMatch) errors.push('no NO_PRICES_TITLE in src/data/plans.ts');

if (built) {
  const page = join(root, 'public', 'subscribe.html');
  const subscribeJs = join(root, 'build', 'pages', 'subscribe.js');
  if (!existsSync(page) || !existsSync(subscribeJs)) {
    errors.push('nothing built: run npm run build before --built');
  } else {
    const html = readFileSync(page, 'utf8');
    if (state === 'sample' && noticeMatch && !html.includes(noticeMatch[1])) {
      errors.push('the page does not carry the sample-values banner although the file is a sample');
    }
    if (state === 'panel' && noticeMatch && html.includes(noticeMatch[1])) {
      errors.push('the page carries the sample-values banner although the panel file exists');
    }
    if (state === 'panel' && !/آخر تحديث/.test(html)) errors.push('the page does not print the panel file time next to the price');
    if (/type="(?:tel|number)"|autocomplete="cc-|name="card/i.test(html)) {
      errors.push('the page has a card field: no pretend checkout');
    }
    // The "no prices" state is drawn from the same built module and checked as text.
    const { renderSubscribe } = require_(subscribeJs);
    // الصفحة ترسم بتصميمها الفعّال: البوّابة تمرّر نفس التصميم الذي يمرّره البناء.
    const { resolveActive } = require_(join(root, 'build', 'design', 'active.js'));
    const noPrices = renderSubscribe({ state: 'none', file: null, path: null }, resolveActive(root));
    if (noPricesMatch && !noPrices.includes(noPricesMatch[1])) errors.push('the "no prices" state does not say so');
    if (/\d{2,}\s*(?:ج\.م|EGP|\$)/.test(noPrices)) errors.push('the "no prices" state shows a number');
  }
}

if (errors.length > 0) {
  console.error('FAIL plans gate:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

const summary =
  state === 'none'
    ? 'no plans file: the "no prices" state'
    : (() => {
        const data = JSON.parse(readFileSync(file, 'utf8'));
        const monthly = data.plans.find((p) => p.id === 'monthly');
        const annual = data.plans.find((p) => p.id === 'annual');
        const save = monthly.amountMinor * 12 - annual.amountMinor;
        return `${state === 'panel' ? 'panel file' : 'sample file'} - monthly ${monthly.amountMinor} - annual ${annual.amountMinor} (piastres) - saves ${save}`;
      })();
console.log(`OK plans: ${summary}${built ? ' - built page matches' : ''}`);
