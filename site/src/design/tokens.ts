/**
 * عقد التصميم: كل قيمة بصرية في الموقع تُسمّى هنا مرة واحدة.
 *
 * الفصل الذي يقوم عليه كل شيء:
 *   - البنية في site/src/styles/main.css: الترتيب والتباعد والحركة، ولا لون فيها
 *     ولا مقاس مكتوب بيدها.
 *   - الرموز (tokens) هنا: لون، وخطّ، ومقاس، ومسافة، وشكل.
 * فالتصميم مجموعة قيم رموز، لا نسخة من الصفحات. وتصحيح في صفحة يصل كل تصميم
 * في اللحظة نفسها، ولا ينحرف تصميم عن البنية أبدًا.
 *
 * ملفّ اللوحة (site/data/export/design.json) يحمل التصميم الفعّال وقيمه، والموقع
 * يبني منه ويخدمه من الطلب التالي. لا نسخة ثانية من أي قيمة في مكان آخر.
 */
import { FONT_IDS, fontStack, isFontId } from './fonts';

export type TokenGroup = 'color' | 'type' | 'space' | 'shape';

export type TokenKind = 'color' | 'length' | 'number' | 'font' | 'shadow' | 'ch';

export interface TokenDef {
  /** اسم الخاصية بلا الشرطتين الأوليين: ground تعني --ground. */
  readonly key: string;
  /** الاسم في لوحة التحكم. */
  readonly label: string;
  readonly group: TokenGroup;
  readonly kind: TokenKind;
  /** سطر واحد يقول ما هذا الرمز وأين يُستعمل. */
  readonly hint: string;
}

export const GROUP_LABEL: Readonly<Record<TokenGroup, string>> = {
  color: 'اللون',
  type: 'الخطّ',
  space: 'المسافة',
  shape: 'الشكل',
};

export const GROUP_HINT: Readonly<Record<TokenGroup, string>> = {
  color: 'الأرضية والحبر والحدود واللون الأساسي، وألوان الصحّ والخطأ.',
  type: 'عائلة الخطّ، والمقاسات، وارتفاع السطر، والأوزان.',
  space: 'وحدة الإيقاع، وعرض العمود، وطول سطر القراءة.',
  shape: 'الاستدارة، وسماكة الحدّ، والظلّ.',
};

export const TOKENS: readonly TokenDef[] = [
  // اللون
  { key: 'ground', label: 'الأرضية', group: 'color', kind: 'color', hint: 'خلفية الصفحة كلها.' },
  { key: 'surface', label: 'السطح', group: 'color', kind: 'color', hint: 'كتلة مرتفعة عن الأرضية: حقل، أو لوح، أو صفّ قائم.' },
  { key: 'surface-alt', label: 'السطح البديل', group: 'color', kind: 'color', hint: 'انزياح لوني خفيف يجمع مجموعة بلا حدّ ولا صندوق.' },
  { key: 'ink', label: 'الحبر', group: 'color', kind: 'color', hint: 'نصّ القراءة الأساسي.' },
  { key: 'ink-muted', label: 'الحبر الثانوي', group: 'color', kind: 'color', hint: 'الشرح والنصّ المساعد.' },
  { key: 'ink-faint', label: 'الحبر الخفيف', group: 'color', kind: 'color', hint: 'السطر الصغير: طوابع وتواريخ وتلميحات.' },
  { key: 'line', label: 'الحدّ الشعري', group: 'color', kind: 'color', hint: 'الخطّ الذي يفصل ولا يُغلّق.' },
  { key: 'line-strong', label: 'الحدّ الواضح', group: 'color', kind: 'color', hint: 'حدّ عنصر يُلمس: حقل، أو زرّ ثانوي.' },
  { key: 'accent', label: 'اللون الأساسي', group: 'color', kind: 'color', hint: 'لون الأكاديمية: الروابط والأزرار والأرقام.' },
  { key: 'accent-ink', label: 'الحبر على الأساسي', group: 'color', kind: 'color', hint: 'نصّ فوق اللون الأساسي.' },
  { key: 'accent-soft', label: 'الأساسي الباهت', group: 'color', kind: 'color', hint: 'خلفية مائلة للون الأساسي: خطوة معلّمة، أو تنبيه هادئ.' },
  { key: 'accent-soft-ink', label: 'الحبر على الباهت', group: 'color', kind: 'color', hint: 'نصّ فوق الأساسي الباهت.' },
  { key: 'ok', label: 'الصحّ', group: 'color', kind: 'color', hint: 'علامة الإجابة الصحيحة، ولا شيء غيرها.' },
  { key: 'bad', label: 'الخطأ', group: 'color', kind: 'color', hint: 'علامة الإجابة الخاطئة، ولا شيء غيرها.' },
  { key: 'warn-bg', label: 'أرضية التنبيه', group: 'color', kind: 'color', hint: 'ملاحظة تحتاج انتباهًا: قيم تجريبية، أو نصّ مؤقّت.' },
  { key: 'warn-line', label: 'حدّ التنبيه', group: 'color', kind: 'color', hint: 'حدّ كتلة التنبيه.' },
  { key: 'warn-ink', label: 'حبر التنبيه', group: 'color', kind: 'color', hint: 'نصّ كتلة التنبيه.' },
  { key: 'qa-bg', label: 'أرضية الأسئلة', group: 'color', kind: 'color', hint: 'لوح الأسئلة، وله أرضيته الداكنة عمدًا: شيء آخر لا نسخة من البطاقة.' },
  { key: 'qa-surface', label: 'سطح السؤال', group: 'color', kind: 'color', hint: 'كتلة السؤال داخل لوح الأسئلة.' },
  { key: 'qa-line', label: 'حدّ السؤال', group: 'color', kind: 'color', hint: 'الحدود داخل لوح الأسئلة.' },
  { key: 'qa-ink', label: 'حبر السؤال', group: 'color', kind: 'color', hint: 'نصّ السؤال والخيارات.' },
  { key: 'qa-ink-muted', label: 'حبر السؤال الثانوي', group: 'color', kind: 'color', hint: 'مقدّمة اللوح وسببه.' },
  { key: 'qa-accent', label: 'أساسي الأسئلة', group: 'color', kind: 'color', hint: 'أرقام الأسئلة وحدودها المعلّمة.' },
  { key: 'qa-ok', label: 'صحّ الأسئلة', group: 'color', kind: 'color', hint: 'حكم الإجابة الصحيحة داخل اللوح.' },
  { key: 'qa-bad', label: 'خطأ الأسئلة', group: 'color', kind: 'color', hint: 'حكم الإجابة الخاطئة داخل اللوح.' },
  { key: 'focus', label: 'حلقة التركيز', group: 'color', kind: 'color', hint: 'الحلقة التي تُرى على لوحة المفاتيح. إن لم تُر في صورة، فهي غير موجودة.' },

  // الخطّ
  { key: 'font-body', label: 'خطّ المتن', group: 'type', kind: 'font', hint: 'الخطّ الذي يُقرأ به النصّ كلّه.' },
  { key: 'font-heading', label: 'خطّ العناوين', group: 'type', kind: 'font', hint: 'خطّ العناوين، وقد يختلف عن خطّ المتن.' },
  { key: 'fs-base', label: 'مقاس المتن', group: 'type', kind: 'length', hint: 'المقاس الذي تُقرأ به الفقرة. لا ينزل تحت 16.' },
  { key: 'fs-sm', label: 'مقاس صغير', group: 'type', kind: 'length', hint: 'نصّ مساعد داخل الكتل.' },
  { key: 'fs-xs', label: 'مقاس دقيق', group: 'type', kind: 'length', hint: 'الطوابع والتلميحات.' },
  { key: 'fs-lg', label: 'مقاس كبير', group: 'type', kind: 'length', hint: 'المقدّمة التي تحت العنوان.' },
  { key: 'fs-h1', label: 'عنوان الصفحة', group: 'type', kind: 'length', hint: 'h1، أكبر ما في الصفحة.' },
  { key: 'fs-h2', label: 'عنوان القسم', group: 'type', kind: 'length', hint: 'h2، عنوان كل كتلة.' },
  { key: 'fs-h3', label: 'عنوان صغير', group: 'type', kind: 'length', hint: 'h3، داخل الكتلة.' },
  { key: 'fs-display', label: 'مقاس الأرقام', group: 'type', kind: 'length', hint: 'الأرقام البارزة: السعر وعدد الدروس.' },
  { key: 'lh-body', label: 'ارتفاع سطر المتن', group: 'type', kind: 'number', hint: 'مساحة السطر. العربية تحتاج أعلى من اللاتينية.' },
  { key: 'lh-tight', label: 'ارتفاع سطر العنوان', group: 'type', kind: 'number', hint: 'أضيق من المتن، ولا ينزل تحت 1.2.' },
  { key: 'weight-body', label: 'وزن المتن', group: 'type', kind: 'number', hint: '400 عادة. 300 لا يُقرأ على الهاتف.' },
  { key: 'weight-bold', label: 'وزن العريض', group: 'type', kind: 'number', hint: '700 عادة، وهو الوزن الوحيد الذي يضمنه كل خطّ هنا.' },

  // المسافة
  { key: 'space', label: 'وحدة الإيقاع', group: 'space', kind: 'length', hint: 'كل مسافة في الموقع مضاعف لها: 4 أو 5 بكسل.' },
  { key: 'wrap', label: 'عرض العمود', group: 'space', kind: 'length', hint: 'أقصى عرض للمحتوى على الشاشات الكبيرة.' },
  { key: 'measure', label: 'طول سطر القراءة', group: 'space', kind: 'ch', hint: 'أقصى طول للفقرة بحروف ch، فلا يمتدّ السطر إلى ما لا يُقرأ.' },

  // الشكل
  { key: 'radius-sm', label: 'استدارة صغيرة', group: 'shape', kind: 'length', hint: 'الشرائح والطوابع.' },
  { key: 'radius', label: 'استدارة', group: 'shape', kind: 'length', hint: 'الحقول والأزرار والكتل.' },
  { key: 'radius-lg', label: 'استدارة كبيرة', group: 'shape', kind: 'length', hint: 'الألواح الكبيرة ولوح الأسئلة.' },
  { key: 'radius-pill', label: 'استدارة كاملة', group: 'shape', kind: 'length', hint: 'المرشّحات والوسوم.' },
  { key: 'border', label: 'سماكة الحدّ', group: 'shape', kind: 'length', hint: 'سماكة كل حدّ في الموقع: 1 بكسل عادة.' },
  { key: 'shadow-sm', label: 'ظلّ خفيف', group: 'shape', kind: 'shadow', hint: 'ظلّ عنصر مرفوع قليلًا. none ظلّ صحيح أيضًا.' },
  { key: 'shadow-md', label: 'ظلّ واضح', group: 'shape', kind: 'shadow', hint: 'ظلّ ما يطفو فوق الصفحة.' },
];

export const TOKEN_KEYS: readonly string[] = TOKENS.map((token) => token.key);

export type Tokens = Readonly<Record<string, string>>;

export interface ThemeDef {
  readonly id: string;
  readonly name: string;
  /** جملة واحدة يقول بها القارئ ما يفرّق هذا التصميم عن غيره. */
  readonly note: string;
  readonly tokens: Tokens;
}

/**
 * التصميم الأول هو الهوية القائمة: ورق دافئ وأخضر عميق، كما هو، مرسومًا بنظام.
 * والثاني والثالث ليسا ظلّين له: كتاب، وليل.
 */
export const THEMES: readonly ThemeDef[] = [
  {
    id: 'paper',
    name: 'ورق',
    note: 'الهوية القائمة: أرضية ورق دافئة، وأخضر عميق، وخطّ الجهاز. هادئ وواضح.',
    tokens: {
      ground: '#fbfaf8',
      surface: '#ffffff',
      'surface-alt': '#f4f1ea',
      ink: '#15181c',
      'ink-muted': '#4b535c',
      'ink-faint': '#5c646d',
      line: '#e4e0d6',
      'line-strong': '#cfc9bb',
      accent: '#0b6b5a',
      'accent-ink': '#ffffff',
      'accent-soft': '#e9f2ee',
      'accent-soft-ink': '#1f4b43',
      ok: '#0f6b46',
      bad: '#9a2c14',
      'warn-bg': '#fdf4e3',
      'warn-line': '#ecd39c',
      'warn-ink': '#5c4300',
      'qa-bg': '#12312c',
      'qa-surface': '#0d2621',
      'qa-line': '#2b4d45',
      'qa-ink': '#ffffff',
      'qa-ink-muted': '#b7cdc6',
      'qa-accent': '#7fc0ab',
      'qa-ok': '#8fd8bd',
      'qa-bad': '#f0c169',
      focus: '#0b6b5a',
      'font-body': 'sans',
      'font-heading': 'sans',
      'fs-base': '17px',
      'fs-sm': '15px',
      'fs-xs': '13px',
      'fs-lg': '19px',
      'fs-h1': '31px',
      'fs-h2': '22px',
      'fs-h3': '18px',
      'fs-display': '27px',
      'lh-body': '1.8',
      'lh-tight': '1.32',
      'weight-body': '400',
      'weight-bold': '700',
      space: '4px',
      wrap: '720px',
      measure: '46ch',
      'radius-sm': '8px',
      radius: '12px',
      'radius-lg': '18px',
      'radius-pill': '999px',
      border: '1px',
      'shadow-sm': '0 1px 2px rgba(21, 24, 28, 0.05)',
      'shadow-md': '0 10px 28px rgba(21, 24, 28, 0.09)',
    },
  },
  {
    id: 'ink',
    name: 'حبر',
    note: 'كتاب: ورق كريمي، ونسخ أميري، وعنّابي هادئ، وزوايا حادّة، وبلا ظلّ. للقراءة الطويلة.',
    tokens: {
      ground: '#f7f2e7',
      surface: '#fffcf4',
      'surface-alt': '#efe7d6',
      ink: '#1b1915',
      'ink-muted': '#4a453c',
      'ink-faint': '#57513f',
      line: '#ded4be',
      'line-strong': '#c3b795',
      accent: '#7a2b26',
      'accent-ink': '#fff8ee',
      'accent-soft': '#f0e2d8',
      'accent-soft-ink': '#5d201c',
      ok: '#2f5c37',
      bad: '#8a2818',
      'warn-bg': '#fbf0d7',
      'warn-line': '#e0c68c',
      'warn-ink': '#57400a',
      'qa-bg': '#2a2119',
      'qa-surface': '#211a13',
      'qa-line': '#4b3c2b',
      'qa-ink': '#fdf8ee',
      'qa-ink-muted': '#d8cab2',
      'qa-accent': '#e3b76c',
      'qa-ok': '#a6d7ad',
      'qa-bad': '#f0b267',
      focus: '#7a2b26',
      'font-body': 'amiri',
      'font-heading': 'amiri',
      'fs-base': '18px',
      'fs-sm': '16px',
      'fs-xs': '13.5px',
      'fs-lg': '20px',
      'fs-h1': '32px',
      'fs-h2': '23px',
      'fs-h3': '19px',
      'fs-display': '28px',
      'lh-body': '1.95',
      'lh-tight': '1.4',
      'weight-body': '400',
      'weight-bold': '700',
      space: '5px',
      wrap: '680px',
      measure: '44ch',
      'radius-sm': '2px',
      radius: '3px',
      'radius-lg': '4px',
      'radius-pill': '999px',
      border: '1px',
      'shadow-sm': 'none',
      'shadow-md': 'none',
    },
  },
  {
    id: 'night',
    name: 'ليل',
    note: 'ليل: أرضية داكنة، ونعناع هادئ، وزوايا أنعم. لمن يقرأ في آخر اليوم.',
    tokens: {
      ground: '#0f1413',
      surface: '#161d1b',
      'surface-alt': '#1b2422',
      ink: '#ecf1ee',
      'ink-muted': '#aebdb8',
      'ink-faint': '#9cabA6',
      line: '#253230',
      'line-strong': '#3a4d49',
      accent: '#5fd3ae',
      'accent-ink': '#08201a',
      'accent-soft': '#16302a',
      'accent-soft-ink': '#a9e5d2',
      ok: '#6fd8a8',
      bad: '#f0917a',
      'warn-bg': '#2a2313',
      'warn-line': '#5a4a1f',
      'warn-ink': '#f2dca0',
      'qa-bg': '#0a0f0e',
      'qa-surface': '#121917',
      'qa-line': '#2a3a36',
      'qa-ink': '#f4f8f6',
      'qa-ink-muted': '#b6c6c1',
      'qa-accent': '#5fd3ae',
      'qa-ok': '#7fe0b4',
      'qa-bad': '#f3a98f',
      focus: '#5fd3ae',
      'font-body': 'sans',
      'font-heading': 'sans',
      'fs-base': '17px',
      'fs-sm': '15px',
      'fs-xs': '13px',
      'fs-lg': '19px',
      'fs-h1': '31px',
      'fs-h2': '22px',
      'fs-h3': '18px',
      'fs-display': '27px',
      'lh-body': '1.85',
      'lh-tight': '1.34',
      'weight-body': '400',
      'weight-bold': '700',
      space: '4px',
      wrap: '720px',
      measure: '46ch',
      'radius-sm': '10px',
      radius: '14px',
      'radius-lg': '20px',
      'radius-pill': '999px',
      border: '1px',
      'shadow-sm': '0 1px 2px rgba(0, 0, 0, 0.4)',
      'shadow-md': '0 12px 30px rgba(0, 0, 0, 0.5)',
    },
  },
];

export const DEFAULT_THEME_ID = 'paper';

export function themeById(id: string): ThemeDef | null {
  return THEMES.find((theme) => theme.id === id) ?? null;
}

export function defaultTokens(themeId: string = DEFAULT_THEME_ID): Tokens {
  const theme = themeById(themeId) ?? themeById(DEFAULT_THEME_ID);
  if (!theme) throw new Error('لا تصميم افتراضي');
  return theme.tokens;
}

/** كل زوج نصّ/خلفية يُقاس ويُشترط. البوّابة واللوحة تقرأان هذه القائمة نفسها. */
export interface ContrastPair {
  readonly fg: string;
  readonly bg: string;
  /** 4.5 لنصّ المتن، و3 للعنصر غير النصّي. */
  readonly min: number;
  readonly label: string;
}

export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  { fg: 'ink', bg: 'ground', min: 4.5, label: 'المتن على الأرضية' },
  { fg: 'ink', bg: 'surface', min: 4.5, label: 'المتن على السطح' },
  { fg: 'ink', bg: 'surface-alt', min: 4.5, label: 'المتن على السطح البديل' },
  { fg: 'ink-muted', bg: 'ground', min: 4.5, label: 'الحبر الثانوي على الأرضية' },
  { fg: 'ink-muted', bg: 'surface', min: 4.5, label: 'الحبر الثانوي على السطح' },
  { fg: 'ink-faint', bg: 'ground', min: 4.5, label: 'الحبر الخفيف على الأرضية' },
  { fg: 'ink-faint', bg: 'surface', min: 4.5, label: 'الحبر الخفيف على السطح' },
  { fg: 'accent', bg: 'ground', min: 4.5, label: 'الرابط على الأرضية' },
  { fg: 'accent', bg: 'surface', min: 4.5, label: 'الرابط على السطح' },
  { fg: 'accent-ink', bg: 'accent', min: 4.5, label: 'نصّ الزرّ على اللون الأساسي' },
  { fg: 'accent-soft-ink', bg: 'accent-soft', min: 4.5, label: 'نصّ على الأساسي الباهت' },
  { fg: 'accent', bg: 'accent-soft', min: 4.5, label: 'الرقم الأساسي على الباهت' },
  { fg: 'warn-ink', bg: 'warn-bg', min: 4.5, label: 'نصّ التنبيه' },
  { fg: 'ok', bg: 'ground', min: 4.5, label: 'علامة الصحّ على الأرضية' },
  { fg: 'bad', bg: 'ground', min: 4.5, label: 'علامة الخطأ على الأرضية' },
  { fg: 'qa-ink', bg: 'qa-bg', min: 4.5, label: 'نصّ السؤال على أرضية اللوح' },
  { fg: 'qa-ink', bg: 'qa-surface', min: 4.5, label: 'نصّ السؤال على سطحه' },
  { fg: 'qa-ink-muted', bg: 'qa-bg', min: 4.5, label: 'مقدّمة اللوح' },
  { fg: 'qa-ink-muted', bg: 'qa-surface', min: 4.5, label: 'سبب الإجابة' },
  { fg: 'qa-accent', bg: 'qa-bg', min: 4.5, label: 'رقم السؤال' },
  { fg: 'qa-ok', bg: 'qa-surface', min: 4.5, label: 'حكم الصحّ' },
  { fg: 'qa-bad', bg: 'qa-surface', min: 4.5, label: 'حكم الخطأ' },
  { fg: 'focus', bg: 'ground', min: 3, label: 'حلقة التركيز على الأرضية' },
  { fg: 'focus', bg: 'surface', min: 3, label: 'حلقة التركيز على السطح' },
];

const COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const LENGTH_RE = /^\d+(?:\.\d+)?(?:px|rem|em)$/;
const NUMBER_RE = /^\d+(?:\.\d+)?$/;
const CH_RE = /^\d+(?:\.\d+)?ch$/;
/** 0 بلا وحدة مقبول في CSS، والباقي بالبكسل: 0 1px 2px rgba(0,0,0,0.06). */
const SHADOW_RE = /^(?:0|\d+(?:\.\d+)?px) (?:0|-?\d+(?:\.\d+)?px) \d+(?:\.\d+)?px (?:rgba?\([^)]*\)|#[0-9a-fA-F]{3,6})$/;

/** يتحقّق من قيمة واحدة بحسب نوع رمزها، ويعيد سبب الرفض أو null. */
export function checkTokenValue(def: TokenDef, value: string): string | null {
  const raw = value.trim();
  if (raw === '') return `«${def.label}»: القيمة فارغة.`;
  switch (def.kind) {
    case 'color':
      return COLOR_RE.test(raw) ? null : `«${def.label}»: اكتب لونًا بالنظام الست عشري، مثل #0b6b5a.`;
    case 'length':
      return LENGTH_RE.test(raw) ? null : `«${def.label}»: اكتب مقاسًا بالبكسل، مثل 17px.`;
    case 'number':
      return NUMBER_RE.test(raw) ? null : `«${def.label}»: اكتب رقمًا، مثل 1.8.`;
    case 'ch':
      return CH_RE.test(raw) ? null : `«${def.label}»: اكتب طولًا بحروف ch، مثل 46ch.`;
    case 'font':
      return isFontId(raw) ? null : `«${def.label}»: خطّ غير موجود في القائمة.`;
    case 'shadow':
      return raw === 'none' || SHADOW_RE.test(raw)
        ? null
        : `«${def.label}»: اكتب ظلًّا مثل 0 1px 2px rgba(0,0,0,0.06)، أو none.`;
  }
}

export interface TokenIssue {
  readonly key: string;
  readonly message: string;
}

/** عقد كامل: كل رمز موجود، وقيمته مقبولة، ولا مفتاح غريب. */
export function validateTokens(input: Record<string, unknown>): TokenIssue[] {
  const issues: TokenIssue[] = [];
  for (const def of TOKENS) {
    const value = input[def.key];
    if (typeof value !== 'string') {
      issues.push({ key: def.key, message: `«${def.label}»: القيمة مفقودة.` });
      continue;
    }
    const reason = checkTokenValue(def, value);
    if (reason) issues.push({ key: def.key, message: reason });
  }
  for (const key of Object.keys(input)) {
    if (!TOKEN_KEYS.includes(key)) issues.push({ key, message: `رمز غير معروف: ${key}` });
  }
  return issues;
}

/** يكمّل تصميمًا ناقصًا من تصميم آخر: القيم المفقودة تُؤخذ منه، لا تُخمَّن. */
export function withFallback(tokens: Record<string, string>, base: Tokens): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of TOKEN_KEYS) out[key] = tokens[key] ?? base[key] ?? '';
  return out;
}

/** الرموز كما تُكتب في CSS. الخطوط تُترجم إلى عائلة كاملة، لا إلى معرّف. */
export function tokenCss(tokens: Tokens, selector = ':root'): string {
  const lines = TOKENS.map((def) => {
    const value = tokens[def.key] ?? '';
    const css = def.kind === 'font' ? fontStack(value) : value;
    return `  --${def.key}: ${css};`;
  });
  return `${selector} {\n${lines.join('\n')}\n}\n`;
}

export const FONT_TOKEN_IDS: readonly string[] = FONT_IDS;
