/**
 * تسميات المخرجات وبواباتها، مأخوذة حرفيًا من دليل الإنتاج:
 * 02-أنواع-المحتوى.md لأسماء المخرجات، و04-بوابات-الجودة.md لأسماء البوابات.
 */
import type { OutputKind } from './types.js';

export const OUTPUT_KINDS: OutputKind[] = ['page', 'image', 'video', 'clip'];

export const OUTPUT_LABEL: Record<OutputKind, string> = {
  page: 'الصفحة',
  image: 'الصورة',
  video: 'فيديو يوتيوب',
  clip: 'المقطع القصير',
};

/** البوابة التي يحملها المخرج في الدليل. بوابة النص والأصالة تسبقان الجميع. */
export const OUTPUT_GATE: Record<OutputKind, string> = {
  page: 'بوابة الصفحة',
  image: 'بوابة الصورة',
  video: 'بوابة الفيديو',
  clip: 'بوابة المقطع القصير',
};

/** بوابتان تمرّ بهما كل المخرجات قبل بوابتها الخاصة. */
export const SHARED_GATES = ['بوابة النص', 'بوابة الأصالة'];

/** لون الحالة بحسب موقعها في مفردات الخريطة (الأكثر شيوعًا أولًا). */
export function statusTone(statuses: string[], status: string): string {
  const index = statuses.indexOf(status);
  return `s${index < 0 ? 0 : index}`;
}

export function isOutputKind(value: string): value is OutputKind {
  return (OUTPUT_KINDS as string[]).includes(value);
}
