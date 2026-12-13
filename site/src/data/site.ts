import { TRACKS, TOTAL_LESSONS, TOTAL_CHAPTERS, TOTAL_TRACKS } from './map.generated';

export const SITE = {
  brand: 'Gexo Academy',
  /** وصف الصفحة الرئيسية في محرّكات البحث. */
  tagline: '91 درسًا في 8 مسارات. كل درس ينتهي بشيء تفعله.',
} as const;

export interface NavItem {
  readonly href: string;
  readonly label: string;
  readonly id: 'home' | 'map' | 'features' | 'subscribe';
}

export const NAV: readonly NavItem[] = [
  { href: 'index.html', label: 'الرئيسية', id: 'home' },
  { href: 'map.html', label: 'الخريطة', id: 'map' },
  { href: 'features.html', label: 'المميزات', id: 'features' },
  { href: 'subscribe.html', label: 'الاشتراك', id: 'subscribe' },
];

/** أرقام الموقع كلها من الخريطة، لا من نصّ مكتوب هنا. */
export const COURSE = {
  lessons: TOTAL_LESSONS,
  chapters: TOTAL_CHAPTERS,
  tracks: TOTAL_TRACKS,
} as const;

const firstTrack = TRACKS[0];
if (!firstTrack) throw new Error('الخريطة فارغة: لا مسار أول');

/**
 * الوحدة الأولى هي ما يجرّبه الزائر مجانًا، وهي الفصل الأول في الخريطة.
 * تُقرأ من الخريطة، فلا تنحرف عن عدد دروسها.
 */
export const FIRST_UNIT = {
  name: firstTrack.name,
  lessons: firstTrack.lessonCount,
} as const;
