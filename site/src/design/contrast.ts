/**
 * حساب التباين: القيمة الوحيدة المسموح بها بين اللوحة والبوّابة.
 *
 * لا يُنشر تصميم فيه زوج نصّ/خلفية تحت الحدّ. الحدّ 4.5 لنصّ المتن و3 للعنصر
 * غير النصّي، وهو حدّ WCAG AA. اللوحة تعرض الرقم أثناء التعديل، والخادم يعيد
 * حسابه عند الحفظ: الشاشة ليست حارسًا، الحفظ هو.
 */
import { CONTRAST_PAIRS, type Tokens } from './tokens';

export interface ContrastResult {
  readonly fg: string;
  readonly bg: string;
  readonly label: string;
  readonly ratio: number;
  readonly min: number;
  readonly ok: boolean;
}

function channel(value: number): number {
  const s = value / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

/** #rgb أو #rrggbb إلى [r,g,b]. */
export function parseHex(hex: string): [number, number, number] | null {
  const raw = hex.trim();
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(raw);
  if (!m) return null;
  let body = m[1] ?? '';
  if (body.length === 3) body = body.split('').map((c) => c + c).join('');
  const n = parseInt(body, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function luminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) throw new Error(`لون غير صالح: ${hex}`);
  const [r, g, b] = rgb;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** نسبة التباين بين لونين، مقرّبة إلى منزلتين. */
export function contrastRatio(fg: string, bg: string): number {
  const a = luminance(fg);
  const b = luminance(bg);
  const light = Math.max(a, b);
  const dark = Math.min(a, b);
  return Math.round(((light + 0.05) / (dark + 0.05)) * 100) / 100;
}

/** كل أزواج العقد، مع النسبة والحدّ. */
export function contrastReport(tokens: Tokens): ContrastResult[] {
  return CONTRAST_PAIRS.map((pair) => {
    const fg = tokens[pair.fg] ?? '#000000';
    const bg = tokens[pair.bg] ?? '#ffffff';
    const ratio = contrastRatio(fg, bg);
    return { fg: pair.fg, bg: pair.bg, label: pair.label, ratio, min: pair.min, ok: ratio >= pair.min };
  });
}

export function failingPairs(tokens: Tokens): ContrastResult[] {
  return contrastReport(tokens).filter((row) => !row.ok);
}
