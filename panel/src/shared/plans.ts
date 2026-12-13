/**
 * الخطط والأسعار: أنواع مشتركة بين الخادم والواجهة.
 *
 * المال يُخزَّن بالقرش (عدد صحيح)، لا بالفاصلة العائمة، لأن 0.1 + 0.2 لا تساوي 0.3
 * في حساب الأسعار. والعرض يُبنى من العدد الصحيح.
 */

export type BillingPeriod = 'once' | 'month' | 'year';

export interface Plan {
  /** معرّف ثابت لا يتغيّر: trial / monthly / annual */
  id: string;
  name: string;
  /** السعر بالقرش: 199 ج.م = 19900 */
  amountMinor: number;
  currency: string;
  billingPeriod: BillingPeriod;
  /** 0 لمرة واحدة، 1 للشهر، 12 للسنة */
  periodMonths: number;
  /** ما تشمله الخطة، سطر لكل بند */
  includes: string[];
  position: number;
  updatedAt: string | null;
}

/** قاعدة التجربة: الوحدة الأولى فقط، ولا شيء بعدها. */
export interface TrialRule {
  scope: 'first_unit';
  units: number;
}

export interface PlansState {
  plans: Plan[];
  trial: TrialRule;
  updatedAt: string | null;
  /** آخر مرة كُتب فيها ملف التصدير (ISO) */
  exportedAt: string | null;
}

/** ملف الأسعار الذي يقرأه الموقع. الحقول هنا هي العقد معه. */
export interface PlansExport {
  schemaVersion: number;
  source: string;
  /** وقت الكتابة: النسخة القديمة على الموقع تُعرَف به */
  generatedAt: string;
  generatedAtLabel: string;
  currency: string;
  trial: {
    planId: string;
    scope: 'first_unit';
    units: number;
    note: string;
  };
  plans: Array<{
    id: string;
    name: string;
    amountMinor: number;
    currency: string;
    billingPeriod: BillingPeriod;
    periodMonths: number;
    includes: string[];
    position: number;
  }>;
  /** بصمة محتوى الخطط، لا تشمل وقت الكتابة */
  checksum: string;
}

export interface ValidationIssue {
  /** اسم الحقل كما يظهر للقارئ */
  field: string;
  planId?: string;
  message: string;
}

export interface PlansChange {
  planId: string;
  field: string;
  from: string;
  to: string;
}

export interface PlansPreview {
  ok: boolean;
  issues: ValidationIssue[];
  changes: PlansChange[];
  /** وقت التصدير الذي سيُكتب إن حُفظ */
  exportAt: string;
}

export const CURRENCY = 'EGP';
export const CURRENCY_LABEL = 'ج.م';
export const EXPORT_SCHEMA_VERSION = 1;

export const PERIOD_LABEL: Record<BillingPeriod, string> = {
  once: 'مرة واحدة',
  month: 'شهري',
  year: 'سنوي',
};

export const PERIOD_MONTHS: Record<BillingPeriod, number> = {
  once: 0,
  month: 1,
  year: 12,
};

export function isBillingPeriod(value: string): value is BillingPeriod {
  return value === 'once' || value === 'month' || value === 'year';
}

/** «199 ج.م» أو «199.50 ج.م» بأرقام غربية. */
export function formatAmount(amountMinor: number, currency: string = CURRENCY): string {
  const label = currency === CURRENCY ? CURRENCY_LABEL : currency;
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.round(amountMinor));
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const body = cents === 0 ? String(whole) : `${whole}.${String(cents).padStart(2, '0')}`;
  return `${negative ? '-' : ''}${body} ${label}`;
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

/**
 * يقرأ سعرًا مكتوبًا بيد إنسان ويحوّله إلى قرش.
 * يقبل أرقامًا عربية-هندية لأن لوحة المفاتيح العربية تكتبها، والفاصلة العشرية.
 */
export function parseAmountInput(input: string): number | null {
  const normalized = input
    .replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
    .replace(/[،,\s]/g, '')
    .replace(/ج\.م|EGP|egp/g, '')
    .replace(/٫/g, '.');
  if (normalized === '') return null;
  if (!/^-?\d+(\.\d{0,2})?$/.test(normalized)) return null;
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 100);
}

export function amountToInput(amountMinor: number): string {
  const abs = Math.abs(Math.round(amountMinor));
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const body = cents === 0 ? String(whole) : `${whole}.${String(cents).padStart(2, '0')}`;
  return amountMinor < 0 ? `-${body}` : body;
}
