/** المال يصل من اللوحة بأصغر وحدة (قرش)، ويُنسَّق للعرض هنا فقط.
 *  لا حساب عشري على المال في أي موضع: القسمة على 100 تُفصل يدويًا. */

const SYMBOLS: Readonly<Record<string, string>> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  AED: 'د.إ',
  USD: '$',
};

export function currencySymbol(code: string): string {
  return SYMBOLS[code] ?? code;
}

/** 19900 ← "199" · 19950 ← "199.50" · 0 ← "0" */
export function formatMinor(amountMinor: number): string {
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.trunc(amountMinor));
  const whole = Math.trunc(abs / 100);
  const frac = abs % 100;
  const wholeText = new Intl.NumberFormat('en-US').format(whole);
  const text = frac === 0 ? wholeText : `${wholeText}.${String(frac).padStart(2, '0')}`;
  return negative ? `-${text}` : text;
}
