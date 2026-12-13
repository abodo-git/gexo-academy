// صيغ العدّ العربية: درس واحد، درسان، 3 دروس، 11 درسًا.
// القاعدة من صوت الأكاديمية: أرقام غربية، والصيغة تتبع العدد.

export interface CountForms {
  readonly one: string;
  readonly two: string;
  readonly few: string;
  readonly many: string;
  readonly zero: string;
}

export const LESSON_FORMS: CountForms = { one: 'درس واحد', two: 'درسان', few: 'دروس', many: 'درسًا', zero: 'لا دروس' };
export const CHAPTER_FORMS: CountForms = { one: 'فصل واحد', two: 'فصلان', few: 'فصول', many: 'فصلًا', zero: 'لا فصول' };
export const TRACK_FORMS: CountForms = { one: 'مسار واحد', two: 'مساران', few: 'مسارات', many: 'مسارًا', zero: 'لا مسارات' };

export function arCount(n: number, forms: CountForms): string {
  if (n === 0) return forms.zero;
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

/** رقم غربي بفواصل الآلاف: 1990 ← 1,990 */
export function num(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}
