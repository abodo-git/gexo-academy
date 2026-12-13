/**
 * الخطط: القيم الافتراضية، والتحقق قبل الحفظ، وبناء ملف التصدير.
 * اللوحة هي مصدر الأرقام، والملف هو العقد مع الموقع.
 */
import { createHash } from 'node:crypto';
import {
  CURRENCY,
  EXPORT_SCHEMA_VERSION,
  PERIOD_LABEL,
  PERIOD_MONTHS,
  formatAmount,
  isBillingPeriod,
  type BillingPeriod,
  type Plan,
  type PlansChange,
  type PlansExport,
  type PlansState,
  type ValidationIssue,
} from '../shared/plans.js';

/** البنية المعتمدة: تجربة مجانية، وخطة شهرية، وخطة سنوية. الأسعار يضعها هو. */
export function defaultPlans(): PlansState {
  const base = { currency: CURRENCY, updatedAt: null as string | null };
  return {
    plans: [
      {
        ...base,
        id: 'trial',
        name: 'التجربة المجانية',
        amountMinor: 0,
        billingPeriod: 'once',
        periodMonths: 0,
        includes: ['الوحدة الأولى'],
        position: 0,
      },
      {
        ...base,
        id: 'monthly',
        name: 'الاشتراك الشهري',
        amountMinor: 0,
        billingPeriod: 'month',
        periodMonths: 1,
        includes: [],
        position: 1,
      },
      {
        ...base,
        id: 'annual',
        name: 'الاشتراك السنوي',
        amountMinor: 0,
        billingPeriod: 'year',
        periodMonths: 12,
        includes: [],
        position: 2,
      },
    ],
    trial: { scope: 'first_unit', units: 1 },
    updatedAt: null,
    exportedAt: null,
  };
}

/**
 * التحقق قبل الحفظ. كل رفض يسمّي الحقل باسمه كما يظهر في الشاشة،
 * وكل الرفض يُجمع معًا حتى لا يُصلح المستخدم عيبًا ليكتشف التالي.
 */
export function validatePlans(state: PlansState): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!Array.isArray(state.plans) || state.plans.length === 0) {
    issues.push({ field: 'الخطط', message: '«الخطط»: لا تُحفظ قائمة فارغة. أضف خطة واحدة على الأقل.' });
    return issues;
  }

  const seen = new Set<string>();
  for (const plan of state.plans) {
    if (seen.has(plan.id)) {
      issues.push({ field: 'المعرّف', planId: plan.id, message: `«المعرّف»: الخطة «${plan.id}» مكررة.` });
    }
    seen.add(plan.id);

    const label = plan.name.trim() === '' ? plan.id : plan.name;
    if (plan.name.trim() === '') {
      issues.push({
        field: 'الاسم',
        planId: plan.id,
        message: `«الاسم»: الخطة «${plan.id}» بلا اسم. اكتب اسمًا يقرأه المتدرب.`,
      });
    }

    if (!Number.isInteger(plan.amountMinor) || plan.amountMinor < 0) {
      issues.push({
        field: 'السعر',
        planId: plan.id,
        message: `«السعر»: في الخطة «${label}» يجب أن يكون عددًا صحيحًا من القروش، لا سالبًا.`,
      });
    }

    if (plan.id === 'trial') {
      if (plan.amountMinor !== 0) {
        issues.push({
          field: 'السعر',
          planId: plan.id,
          message: `«السعر»: خطة التجربة «${label}» تبقى صفرًا. التجربة مجانية.`,
        });
      }
    } else if (plan.amountMinor === 0) {
      issues.push({
        field: 'السعر',
        planId: plan.id,
        message: `«السعر»: الخطة المدفوعة «${label}» لا تُحفظ بسعر صفر. اكتب سعرها أو اجعلها غير معروضة.`,
      });
    }

    if (!isBillingPeriod(plan.billingPeriod)) {
      issues.push({
        field: 'المدة',
        planId: plan.id,
        message: `«المدة»: في الخطة «${label}» يجب أن تكون: ${Object.values(PERIOD_LABEL).join(' أو ')}.`,
      });
    } else if (PERIOD_MONTHS[plan.billingPeriod] !== plan.periodMonths) {
      issues.push({
        field: 'المدة',
        planId: plan.id,
        message: `«المدة»: الخطة «${label}» ${PERIOD_LABEL[plan.billingPeriod]}، فلا بد أن تكون ${PERIOD_MONTHS[plan.billingPeriod]} شهرًا.`,
      });
    }
  }

  if (!state.plans.some((plan) => plan.id === 'trial')) {
    issues.push({ field: 'التجربة', message: '«التجربة»: خطة التجربة المجانية مطلوبة ولا تُحذف.' });
  }

  if (state.trial.scope !== 'first_unit' || state.trial.units !== 1) {
    issues.push({
      field: 'قاعدة التجربة',
      message: '«قاعدة التجربة»: التجربة تغطي الوحدة الأولى فقط، ولا شيء بعدها.',
    });
  }

  const monthly = state.plans.find((plan) => plan.id === 'monthly');
  const annual = state.plans.find((plan) => plan.id === 'annual');
  if (monthly && annual && monthly.amountMinor > 0 && annual.amountMinor > 0) {
    const twelveMonths = monthly.amountMinor * 12;
    if (annual.amountMinor >= twelveMonths) {
      issues.push({
        field: 'السعر السنوي',
        planId: annual.id,
        message: `«السعر السنوي»: ${formatAmount(annual.amountMinor)} ليس أقل من اثني عشر شهرًا (${formatAmount(twelveMonths)}). الخطة السنوية يجب أن تكون أرخص في المجموع.`,
      });
    }
  }

  return issues;
}

/** ما سيغيّره الحفظ، بالاسم المقروء، ليُعرض قبل الحفظ. */
export function diffPlans(before: PlansState, after: PlansState): PlansChange[] {
  const changes: PlansChange[] = [];
  for (const next of after.plans) {
    const prev = before.plans.find((plan) => plan.id === next.id);
    if (!prev) {
      changes.push({ planId: next.id, field: 'خطة جديدة', from: '—', to: next.name });
      continue;
    }
    if (prev.name !== next.name) {
      changes.push({ planId: next.id, field: 'الاسم', from: prev.name, to: next.name });
    }
    if (prev.amountMinor !== next.amountMinor) {
      changes.push({
        planId: next.id,
        field: 'السعر',
        from: formatAmount(prev.amountMinor),
        to: formatAmount(next.amountMinor),
      });
    }
    if (prev.billingPeriod !== next.billingPeriod) {
      changes.push({
        planId: next.id,
        field: 'المدة',
        from: PERIOD_LABEL[prev.billingPeriod as BillingPeriod] ?? prev.billingPeriod,
        to: PERIOD_LABEL[next.billingPeriod] ?? next.billingPeriod,
      });
    }
    if (prev.includes.join('\n') !== next.includes.join('\n')) {
      changes.push({
        planId: next.id,
        field: 'ما تشمله',
        from: `${prev.includes.length} بندًا`,
        to: `${next.includes.length} بندًا`,
      });
    }
  }
  for (const prev of before.plans) {
    if (!after.plans.some((plan) => plan.id === prev.id)) {
      changes.push({ planId: prev.id, field: 'خطة محذوفة', from: prev.name, to: '—' });
    }
  }
  return changes;
}

/** ملف الأسعار الذي يقرأه الموقع. */
export function buildExport(state: PlansState, writtenAt: Date): PlansExport {
  const plans = [...state.plans]
    .sort((a, b) => a.position - b.position)
    .map((plan: Plan) => ({
      id: plan.id,
      name: plan.name,
      amountMinor: plan.amountMinor,
      currency: plan.currency || CURRENCY,
      billingPeriod: plan.billingPeriod,
      periodMonths: plan.periodMonths,
      includes: [...plan.includes],
      position: plan.position,
    }));

  const trialPlan = plans.find((plan) => plan.id === 'trial');
  const payload = { trial: state.trial, plans };
  const checksum = createHash('sha256').update(JSON.stringify(payload), 'utf8').digest('hex');

  return {
    schemaVersion: EXPORT_SCHEMA_VERSION,
    source: 'gexo-academy-panel',
    generatedAt: writtenAt.toISOString(),
    generatedAtLabel: writtenAt.toLocaleString('en-GB', { timeZone: 'Africa/Cairo' }),
    currency: CURRENCY,
    trial: {
      planId: trialPlan ? trialPlan.id : 'trial',
      scope: 'first_unit',
      units: state.trial.units,
      note: 'التجربة تغطي الوحدة الأولى فقط، ولا شيء بعدها.',
    },
    plans,
    checksum,
  };
}
