/**
 * الخطوط المتاحة للتصميم: قائمة مُنتقاة، لا حقل نصّ حرّ.
 *
 * حقل نصّ حرّ يعطي المستخدم خطًّا ليس على جهاز الزائر، فتقع الصفحة على خطّ
 * احتياطي بلا أن يقول أحد. فكل خطّ هنا معروف النهاية: إمّا خطّ الجهاز، أو
 * ملفّ محمّل من هذا الموقع نفسه (site/src/fonts/) لا من خادم غيره.
 */

export interface FontChoice {
  /** المعرّف الذي يُحفظ في التصميم. */
  readonly id: string;
  /** الاسم في اللوحة. */
  readonly label: string;
  /** قيمة font-family كما تُكتب في CSS. */
  readonly stack: string;
  /** ما يكلّفه على الزائر، بالبايت. */
  readonly note: string;
}

export const FONTS: readonly FontChoice[] = [
  {
    id: 'sans',
    label: 'خطّ الجهاز',
    stack: '"Segoe UI", system-ui, -apple-system, "Noto Sans Arabic", Tahoma, sans-serif',
    note: 'لا تحميل ولا بايت من الشبكة. يُقرأ بخطّ الجهاز الذي اعتاد عليه القارئ.',
  },
  {
    id: 'amiri',
    label: 'أميري (نسخ)',
    stack: '"Amiri", "Noto Naskh Arabic", "Traditional Arabic", serif',
    note: 'نسخ محمّل من هذا الموقع: 129 كيلوبايت للوزنين 400 و700، ويُحمَّل مرة واحدة ثم يُحفظ. لا يُحمَّل إلا لمن اختار تصميمًا يستعمله.',
  },
  {
    id: 'naskh',
    label: 'نسخ الجهاز',
    stack: '"Noto Naskh Arabic", "Traditional Arabic", "Al Bayan", "Times New Roman", serif',
    note: 'نسخ من الجهاز إن وُجد، وإلا يعود إلى serif. لا تحميل، لكن الشكل يختلف بين جهاز وجهاز.',
  },
];

export const FONT_IDS: readonly string[] = FONTS.map((font) => font.id);

export function fontStack(id: string): string {
  const found = FONTS.find((font) => font.id === id);
  if (!found) throw new Error(`خطّ غير معروف: ${id}`);
  return found.stack;
}

export function isFontId(value: string): boolean {
  return FONT_IDS.includes(value);
}
