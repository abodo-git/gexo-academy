import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * الباقات والأسعار.
 *
 * السعر ليس في الكود ولا في الصفحة: لوحة التحكم تصدّر ملفًا، والموقع يقرأه.
 * هذا هو الموضع الوحيد الذي يُقرأ فيه السعر، وهذا هو شكل الملف الوحيد.
 *
 * الحالات الثلاث، بالترتيب:
 *   panel  — data/export/plans.json: ملف اللوحة. أسعار حقيقية ومعها وقت التوليد.
 *   sample — data/plans.sample.json: قيم موسومة للتجريب، والصفحة تقول ذلك.
 *   none   — لا ملف: الصفحة تقول «لم تُحدَّد الأسعار» ولا تعرض رقمًا.
 *
 * المال يصل بأصغر وحدة (قرش): amountMinor. لا حساب عشري عليه.
 */
export type BillingPeriod = 'once' | 'month' | 'year';
export type PlanId = 'trial' | 'monthly' | 'annual';

export interface Plan {
  readonly id: PlanId;
  readonly name: string;
  /** بالقرش: 199.00 ج.م = 19900. */
  readonly amountMinor: number;
  readonly currency: string;
  readonly billingPeriod: BillingPeriod;
  readonly periodMonths: number;
  /** سطر لكل بند كما كتبه هو في اللوحة. */
  readonly includes: readonly string[];
  readonly position: number;
}

export interface PlansFile {
  readonly schemaVersion: 1;
  readonly source: string;
  readonly generatedAt: string;
  readonly generatedAtLabel: string;
  readonly currency: string;
  readonly trial: {
    readonly planId: string;
    readonly scope: 'first_unit';
    readonly units: number;
    readonly note: string;
  };
  readonly plans: readonly Plan[];
  readonly checksum?: string;
}

export type PlansState = 'panel' | 'sample' | 'none';

export interface PlansSource {
  readonly state: PlansState;
  /** null في حالة none: لا سعر في الصفحة. */
  readonly file: PlansFile | null;
  readonly path: string | null;
}

export const PANEL_FILE = 'data/export/plans.json';
export const SAMPLE_FILE = 'data/plans.sample.json';

export const SAMPLE_NOTICE =
  'أرقام هذه الصفحة تجريبية للعرض، وليست أسعارًا. لم تُصدَّر الأسعار من لوحة التحكم بعد، ولا شيء هنا يُحصَّل.';

export const NO_PRICES_TITLE = 'الأسعار لم تُحدَّد بعد';
export const NO_PRICES_TEXT =
  'لم تُضبط الأسعار في لوحة التحكم، فلا يعرض هذا الموقع رقمًا. لا صفر ولا تقدير: السعر يظهر هنا يوم يُضبط، ويأتي من ملف اللوحة.';

function fail(msg: string): never {
  throw new Error('ملف الباقات لا يطابق العقد: ' + msg);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function str(v: unknown, field: string): string {
  if (typeof v !== 'string' || v.trim() === '') fail(`${field} نصّ فارغ`);
  return v;
}

function int(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) fail(`${field} ليس عددًا صحيحًا`);
  return v;
}

/** يرفض أي ملف لا يطابق العقد، بدل أن يرسم صفحة نصفها فارغ. */
export function validatePlans(input: unknown): PlansFile {
  if (!isRecord(input)) fail('الجذر ليس كائنًا');
  if (input['schemaVersion'] !== 1) fail('schemaVersion يجب أن تكون 1');

  const source = str(input['source'], 'source');
  const generatedAt = str(input['generatedAt'], 'generatedAt');
  if (Number.isNaN(Date.parse(generatedAt))) fail('generatedAt ليس وقتًا مقروءًا');
  const generatedAtLabel = str(input['generatedAtLabel'], 'generatedAtLabel');
  const currency = str(input['currency'], 'currency');

  const trial = input['trial'];
  if (!isRecord(trial)) fail('trial ناقصة');
  if (trial['scope'] !== 'first_unit') fail("trial.scope يجب أن تكون 'first_unit'");
  const trialUnits = int(trial['units'], 'trial.units');
  if (trialUnits < 1) fail('trial.units أقل من 1');

  const rawPlans = input['plans'];
  if (!Array.isArray(rawPlans) || rawPlans.length === 0) fail('plans فارغة');

  const plans: Plan[] = [];
  for (const raw of rawPlans) {
    if (!isRecord(raw)) fail('بند باقة ليس كائنًا');
    const id = str(raw['id'], 'plans[].id');
    if (id !== 'trial' && id !== 'monthly' && id !== 'annual') fail(`id غير معروف: ${id}`);
    const billingPeriod = raw['billingPeriod'];
    if (billingPeriod !== 'once' && billingPeriod !== 'month' && billingPeriod !== 'year') {
      fail(`billingPeriod غير معروف في ${id}`);
    }
    const amountMinor = int(raw['amountMinor'], `amountMinor في ${id}`);
    if (amountMinor < 0) fail(`amountMinor سالب في ${id}`);
    // الصفر مسموح للتجربة وحدها. صفر على باقة مدفوعة لا يصل إلى زائر أبدًا.
    if (id !== 'trial' && amountMinor === 0) fail(`باقة ${id} بسعر صفر: صفر لا يُعرض سعرًا`);
    const includes = raw['includes'];
    if (!Array.isArray(includes) || includes.some((s) => typeof s !== 'string')) fail(`includes في ${id} ليست قائمة نصوص`);
    plans.push({
      id,
      name: str(raw['name'], `name في ${id}`),
      amountMinor,
      currency: str(raw['currency'], `currency في ${id}`),
      billingPeriod,
      periodMonths: int(raw['periodMonths'], `periodMonths في ${id}`),
      includes: includes as string[],
      position: int(raw['position'], `position في ${id}`),
    });
  }

  plans.sort((a, b) => a.position - b.position);

  const monthly = plans.find((p) => p.id === 'monthly');
  const annual = plans.find((p) => p.id === 'annual');
  if (!monthly) fail('لا باقة شهرية');
  if (!annual) fail('لا باقة سنوية');
  if (annual.billingPeriod !== 'year') fail('الباقة السنوية ليست year');
  if (monthly.billingPeriod !== 'month') fail('الباقة الشهرية ليست month');
  if (annual.amountMinor >= monthly.amountMinor * 12) {
    fail(
      `السنة ${annual.amountMinor} ليست أرخص من 12 شهرًا (${monthly.amountMinor})، وهذا قراره: السنوي أرخص`,
    );
  }

  const checksum = input['checksum'];
  if (checksum !== undefined && (typeof checksum !== 'string' || !/^[0-9a-f]{64}$/i.test(checksum))) {
    fail('checksum ليس sha256');
  }

  return {
    schemaVersion: 1,
    source,
    generatedAt,
    generatedAtLabel,
    currency,
    trial: { planId: str(trial['planId'], 'trial.planId'), scope: 'first_unit', units: trialUnits, note: str(trial['note'], 'trial.note') },
    plans,
    ...(checksum === undefined ? {} : { checksum: checksum as string }),
  };
}

function readAndValidate(path: string, expectSource: string): PlansFile {
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  const file = validatePlans(parsed);
  if (file.source !== expectSource) {
    fail(`${path}: source هي «${file.source}»، والمتوقّع «${expectSource}»`);
  }
  return file;
}

/** ملف اللوحة إن وُجد، وإلا الملف التجريبي، وإلا «لا أسعار». */
export function loadPlans(root: string): PlansSource {
  const panelPath = join(root, PANEL_FILE);
  if (existsSync(panelPath)) {
    return { state: 'panel', file: readAndValidate(panelPath, 'gexo-academy-panel'), path: PANEL_FILE };
  }
  const samplePath = join(root, SAMPLE_FILE);
  if (existsSync(samplePath)) {
    return { state: 'sample', file: readAndValidate(samplePath, 'sample'), path: SAMPLE_FILE };
  }
  return { state: 'none', file: null, path: null };
}

/** فرق السنة عن 12 شهرًا، بحساب صحيح على القروش. */
export function annualSaving(file: PlansFile): { amountMinor: number; percent: number } | null {
  const monthly = file.plans.find((p) => p.id === 'monthly');
  const annual = file.plans.find((p) => p.id === 'annual');
  if (!monthly || !annual) return null;
  const full = monthly.amountMinor * 12;
  const saving = full - annual.amountMinor;
  if (saving <= 0) return null;
  return { amountMinor: saving, percent: Math.round((saving * 100) / full) };
}
