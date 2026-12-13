import { WRITTEN_LESSONS, TOTAL_LESSONS } from './map.generated';

/**
 * ما يُقال للزائر عن الدروس الجاهزة.
 *
 * الحالة اليوم: درس واحد مكتوب من 91، والباقي خريطة معتمدة. الصفحة تقول ذلك
 * بصراحة بدل أن تترك الزائر يفهم أن كل الدروس جاهزة. لا تعد بموعد: لا موعد
 * مقرَّرًا لكل درس.
 *
 * لا تُطفئ هذا السطر قبل أن تُكتب الدروس، وحين تُكتب كلها اجعله false.
 */
export const SHOW_WRITTEN_LESSONS = true;

export function availabilityLine(): string | null {
  if (!SHOW_WRITTEN_LESSONS) return null;
  if (WRITTEN_LESSONS >= TOTAL_LESSONS) return null;
  const written = WRITTEN_LESSONS === 1 ? 'درس واحد' : `${WRITTEN_LESSONS} دروس`;
  return `مكتوب حتى الآن: ${written} من ${TOTAL_LESSONS}. الباقي خريطة معتمدة، ولم يُكتب بعد.`;
}
