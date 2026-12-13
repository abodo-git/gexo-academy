/**
 * الإعدادات: الخطط والأسعار.
 *
 * الأرقام هنا هي المصدر الوحيد: الموقع يقرأ ملف التصدير ولا يحتفظ بنسخة.
 * والسعر مال، فلا يُحفظ قبل أن يُعرض ما سيُحفظ، ولا يُحفظ سعر صفر في خطة مدفوعة.
 */
import { api, clear, el, timeLabel, toast } from './dom.js';
import {
  CURRENCY,
  CURRENCY_LABEL,
  PERIOD_LABEL,
  PERIOD_MONTHS,
  amountToInput,
  formatAmount,
  isBillingPeriod,
  parseAmountInput,
  type BillingPeriod,
  type Plan,
  type PlansPreview,
  type PlansState,
  type ValidationIssue,
} from '../shared/plans.js';

interface SaveResult {
  state: PlansState;
  export: { generatedAt: string; checksum: string };
  exportPath: string;
}

export async function renderSettings(
  host: HTMLElement,
  options: { openReview?: boolean } = {},
): Promise<void> {
  const state = await api<PlansState>('/api/plans');
  const model: Plan[] = state.plans.map((plan) => ({ ...plan, includes: [...plan.includes] }));
  const priceText = new Map<string, string>();
  const includesText = new Map<string, string>();
  for (const plan of model) {
    priceText.set(plan.id, amountToInput(plan.amountMinor));
    includesText.set(plan.id, plan.includes.join('\n'));
  }
  let exportedAt = state.exportedAt;

  const collect = (): { plans: Plan[]; issues: ValidationIssue[] } => {
    const issues: ValidationIssue[] = [];
    const plans = model.map((plan, index) => {
      const raw = priceText.get(plan.id) ?? '';
      let amount = plan.id === 'trial' ? 0 : parseAmountInput(raw);
      if (plan.id !== 'trial' && amount === null) {
        issues.push({
          field: 'السعر',
          planId: plan.id,
          message: `«السعر»: في الخطة «${plan.name || plan.id}» اكتب رقمًا، مثل 199 أو 199.50.`,
        });
        amount = 0;
      }
      return {
        ...plan,
        amountMinor: amount ?? 0,
        includes: (includesText.get(plan.id) ?? '')
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line !== ''),
        position: index,
      };
    });
    return { plans, issues };
  };

  const buildState = (): PlansState => ({
    plans: collect().plans,
    trial: { scope: 'first_unit', units: 1 },
    updatedAt: state.updatedAt,
    exportedAt,
  });

  /* ------------------------------ البطاقات ------------------------------ */

  const cards = el('div', { class: 'plan-cards' });

  const drawCards = (): void => {
    clear(cards);
    const { plans } = collect();
    for (const plan of plans) {
      const isTrial = plan.id === 'trial';
      const priceInput = el('input', {
        class: 'price-input',
        type: 'text',
        inputmode: 'decimal',
        dir: 'ltr',
        'aria-label': `سعر ${plan.name || plan.id}`,
        value: priceText.get(plan.id) ?? '',
        ...(isTrial ? { disabled: 'true' } : {}),
        oninput: (event: Event) => {
          priceText.set(plan.id, (event.target as HTMLInputElement).value);
          const amount = parseAmountInput((event.target as HTMLInputElement).value);
          priceHint.textContent =
            amount === null
              ? 'اكتب رقمًا، مثل 199 أو 199.50'
              : `${formatAmount(amount)} · ${PERIOD_LABEL[plan.billingPeriod]}`;
        },
      }) as HTMLInputElement;

      const priceHint = el(
        'span',
        { class: 'price-hint' },
        isTrial ? 'مجانية' : `${formatAmount(plan.amountMinor)} · ${PERIOD_LABEL[plan.billingPeriod]}`,
      );

      const nameInput = el('input', {
        class: 'plan-name-input',
        type: 'text',
        'aria-label': 'اسم الخطة',
        value: plan.name,
        oninput: (event: Event) => {
          plan.name = (event.target as HTMLInputElement).value;
        },
      }) as HTMLInputElement;

      const periodSelect = el(
        'select',
        {
          class: 'filter',
          'aria-label': 'مدة الفوترة',
          ...(isTrial ? { disabled: 'true' } : {}),
          onchange: (event: Event) => {
            const value = (event.target as HTMLSelectElement).value;
            if (!isBillingPeriod(value)) return;
            plan.billingPeriod = value as BillingPeriod;
            plan.periodMonths = PERIOD_MONTHS[value];
            const amount = parseAmountInput(priceText.get(plan.id) ?? '');
            priceHint.textContent =
              amount === null
                ? 'اكتب رقمًا، مثل 199 أو 199.50'
                : `${formatAmount(amount)} · ${PERIOD_LABEL[value]}`;
          },
        },
        ...(Object.keys(PERIOD_LABEL) as BillingPeriod[]).map((period) =>
          el(
            'option',
            { value: period, ...(period === plan.billingPeriod ? { selected: 'selected' } : {}) },
            PERIOD_LABEL[period],
          ),
        ),
      );

      const includesArea = el('textarea', {
        class: 'includes-input',
        rows: '3',
        'aria-label': 'ما تشمله الخطة، سطر لكل بند',
        placeholder: 'سطر لكل بند: كل الوحدات، فيديو لكل درس، صورة ملخص...',
        oninput: (event: Event) => {
          includesText.set(plan.id, (event.target as HTMLTextAreaElement).value);
        },
      }) as HTMLTextAreaElement;
      includesArea.value = includesText.get(plan.id) ?? '';

      cards.append(
        el(
          'section',
          { class: 'plan-card' },
          el(
            'header',
            { class: 'plan-head' },
            el('span', { class: 'plan-id' }, plan.id),
            nameInput,
            isTrial ? el('span', { class: 'chip s1' }, 'مجانية') : null,
          ),
          el(
            'div',
            { class: 'plan-row' },
            el(
              'label',
              { class: 'field' },
              el('span', { class: 'field-label' }, 'السعر'),
              el('div', { class: 'price-wrap' }, priceInput, el('span', { class: 'currency' }, CURRENCY_LABEL)),
              priceHint,
            ),
            el(
              'label',
              { class: 'field' },
              el('span', { class: 'field-label' }, 'المدة'),
              periodSelect,
              el('span', { class: 'price-hint' }, `${plan.periodMonths} شهرًا`),
            ),
          ),
          el(
            'label',
            { class: 'field wide' },
            el('span', { class: 'field-label' }, 'ما تشمله'),
            includesArea,
          ),
        ),
      );
    }
  };

  drawCards();

  /* ------------------------------ مراجعة الحفظ ------------------------------ */

  const reviewButton = el(
    'button',
    {
      class: 'primary',
      type: 'button',
      onclick: async () => {
        const local = collect();
        const next = buildState();
        let preview: PlansPreview | null = null;
        if (local.issues.length === 0) {
          try {
            preview = await api<PlansPreview>('/api/plans/preview', {
              method: 'POST',
              body: JSON.stringify(next),
            });
          } catch (error) {
            toast(error instanceof Error ? error.message : 'تعذّرت المراجعة', 'error');
            return;
          }
        }
        openReview(next, local.issues, preview);
      },
    },
    'راجع الحفظ',
  );

  const openReview = (
    next: PlansState,
    localIssues: ValidationIssue[],
    preview: PlansPreview | null,
  ): void => {
    const issues = [...localIssues, ...(preview?.issues ?? [])];
    const changes = preview?.changes ?? [];
    const exportAt = preview?.exportAt ?? new Date().toISOString();

    const close = (): void => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };

    const saveButton = el(
      'button',
      {
        class: 'primary',
        type: 'button',
        ...(issues.length > 0 ? { disabled: 'true' } : {}),
        onclick: async () => {
          saveButton.setAttribute('disabled', 'true');
          try {
            const result = await api<SaveResult>('/api/plans', {
              method: 'POST',
              body: JSON.stringify(next),
            });
            exportedAt = result.state.exportedAt;
            close();
            toast(`حُفظت الخطط · كُتب ملف الأسعار ${timeLabel(result.export.generatedAt)}`);
            await renderSettings(host);
          } catch (error) {
            toast(error instanceof Error ? error.message : 'لم تُحفظ الخطط', 'error');
            saveButton.removeAttribute('disabled');
          }
        },
      },
      'احفظ',
    );

    const modal = el(
      'div',
      { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'مراجعة حفظ الخطط' },
      el(
        'header',
        { class: 'modal-head' },
        el('h2', null, 'ما سيُحفظ'),
        el('button', { class: 'ghost small', type: 'button', onclick: close, 'aria-label': 'إغلاق' }, '×'),
      ),
      el(
        'p',
        { class: 'modal-summary' },
        `وقت التصدير الذي سيُكتب في الملف: ${timeLabel(exportAt)} · الملف يقرأه الموقع مباشرة`,
      ),
      el(
        'div',
        { class: 'modal-body' },
        issues.length > 0
          ? el(
              'div',
              { class: 'issue-box' },
              el('strong', null, `لن يُحفظ شيء: ${issues.length} عيبًا يجب إصلاحه`),
              el('ul', { class: 'issue-list' }, ...issues.map((issue) => el('li', null, issue.message))),
            )
          : null,
        el(
          'section',
          { class: 'modal-section' },
          el('h3', null, 'الخطط'),
          el(
            'table',
            { class: 'conflict-table' },
            el(
              'thead',
              null,
              el(
                'tr',
                null,
                el('th', null, 'المعرّف'),
                el('th', null, 'الاسم'),
                el('th', null, 'السعر'),
                el('th', null, 'المدة'),
                el('th', null, 'ما تشمله'),
              ),
            ),
            el(
              'tbody',
              null,
              ...next.plans.map((plan) =>
                el(
                  'tr',
                  null,
                  el('td', { class: 'num' }, plan.id),
                  el('td', null, plan.name.trim() === '' ? '—' : plan.name),
                  el('td', null, formatAmount(plan.amountMinor, plan.currency || CURRENCY)),
                  el('td', null, PERIOD_LABEL[plan.billingPeriod]),
                  el('td', null, `${plan.includes.length} بندًا`),
                ),
              ),
            ),
          ),
          el(
            'p',
            { class: 'hint' },
            'قاعدة التجربة: الوحدة الأولى فقط، ولا شيء بعدها. لا تُحفظ قاعدة أخرى.',
          ),
        ),
        el(
          'section',
          { class: 'modal-section' },
          el('h3', null, 'ما تغيّر عن المحفوظ'),
          changes.length === 0
            ? el('p', { class: 'hint' }, 'لا قيمة تغيّرت.')
            : el(
                'ul',
                { class: 'modal-list' },
                ...changes.map((change) =>
                  el(
                    'li',
                    null,
                    `${change.planId} · ${change.field}`,
                    el('span', { class: 'stamp' }, `${change.from} ← ${change.to}`),
                  ),
                ),
              ),
        ),
      ),
      el(
        'footer',
        { class: 'modal-foot' },
        el(
          'span',
          { class: 'hint' },
          issues.length > 0
            ? 'أصلح العيوب المذكورة أعلاه، ثم راجع الحفظ مرة أخرى.'
            : 'بالحفظ يُكتب ملف الأسعار، ويقرأه الموقع.',
        ),
        el(
          'div',
          { class: 'modal-actions' },
          el('button', { class: 'ghost', type: 'button', onclick: close }, 'ألغِ'),
          saveButton,
        ),
      ),
    );

    const overlay = el(
      'div',
      {
        class: 'overlay',
        onclick: (event: Event) => {
          if (event.target === overlay) close();
        },
      },
      modal,
    );

    document.addEventListener('keydown', onKey);
    document.body.append(overlay);
  };

  /* ------------------------------ التصدير ------------------------------ */

  const exportCard = el(
    'section',
    { class: 'card tight export-card' },
    el('h2', null, 'ملف الأسعار للموقع'),
    el(
      'p',
      { class: 'hint' },
      'الموقع يقرأ هذا الملف ولا يحتفظ بنسخة من الأرقام. رقم واحد، ومكان واحد، وتغيير هنا يظهر هناك.',
    ),
    el(
      'p',
      { class: 'export-line' },
      exportedAt
        ? el('span', null, `آخر تصدير: ${timeLabel(exportedAt)}`)
        : el('span', { class: 'chip s0' }, 'لم يُصدَّر بعد'),
    ),
    exportedAt
      ? el('a', { class: 'download', href: '/api/plans/export', download: 'plans.json' }, 'نزّل plans.json')
      : el('span', { class: 'hint' }, 'اضبط الأسعار واحفظها، فيُكتب الملف وتُفتح هنا وصلة تنزيله.'),
    el('p', { class: 'hint mono' }, 'site/data/export/plans.json'),
  );

  /* ------------------------------ التخطيط ------------------------------ */

  const needsPrices = model.some((plan) => plan.id !== 'trial' && plan.amountMinor === 0);

  const topbar = el(
    'header',
    { class: 'topbar' },
    el(
      'div',
      { class: 'brand' },
      el('span', { class: 'brand-mark' }, 'G'),
      el(
        'div',
        { class: 'brand-text' },
        el('h1', null, 'الإعدادات'),
        el('p', { class: 'brand-meta' }, 'الخطط والأسعار · اللوحة مصدر الأرقام التي يقرأها الموقع'),
      ),
    ),
    el(
      'div',
      { class: 'topbar-actions' },
      el('a', { class: 'back', href: '#/board' }, '→ كل الدروس'),
      el(
        'button',
        { class: 'primary', type: 'button', onclick: () => reviewButton.click() },
        'راجع الحفظ',
      ),
    ),
  );

  clear(host);
  host.append(topbar);
  if (needsPrices) {
    host.append(
      el(
        'div',
        { class: 'banner' },
        el(
          'span',
          null,
          'الأسعار لم تُضبط بعد. الخطة المدفوعة لا تُحفظ بسعر صفر، فلا ملف تصدير قبل أن تكتب أسعارك.',
        ),
      ),
    );
  }
  host.append(
    el(
      'div',
      { class: 'settings-layout' },
      el('div', { class: 'main-col' }, cards),
      el('aside', { class: 'side' }, exportCard),
    ),
    el('div', { class: 'settings-actions' }, reviewButton),
  );

  if (options.openReview) reviewButton.click();
}
