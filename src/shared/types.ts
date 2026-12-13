/**
 * الأنواع المشتركة بين الخادم والواجهة.
 * كل ما يخصّ الدرس ومخرجاته يُعرَّف هنا مرة واحدة، ويستعمله الطرفان.
 */

/** المخرجات الأربعة لكل درس، كما في 02-أنواع-المحتوى.md */
export type OutputKind = 'page' | 'image' | 'video' | 'clip';

/** المخرج الواحد: صفّ له حالته وبوابته، لا عمود على الدرس. */
export interface OutputRow {
  lessonId: string;
  kind: OutputKind;
  /** من مفردات الخريطة نفسها، لا من قائمة مخترعة هنا. */
  status: string;
  /** اسم البوابة من 04-بوابات-الجودة.md */
  gate: string;
  notes: string;
  link: string;
  updatedAt: string | null;
}

/** الوحدة (الفصل) كما تُقرأ من عمود «الفصل» في الخريطة. */
export interface Unit {
  id: string;
  /** رقم الفصل: 0 أو 1.1 أو 7 */
  code: string;
  title: string;
  track: string;
  position: number;
  lessonCount: number;
}

export interface LessonSummary {
  id: string;
  number: number;
  unitId: string;
  track: string;
  title: string;
  outcome: string;
  status: string;
  hasBody: boolean;
  updatedAt: string | null;
  outputs: Array<{ kind: OutputKind; status: string }>;
}

export interface UnitWithLessons extends Unit {
  lessons: LessonSummary[];
}

export interface BoardMeta {
  store: string;
  mapPath: string;
  mapSha: string;
  importedAt: string;
  /** مفردات الحالة كما وردت في الخريطة، بترتيب ظهورها. */
  statuses: string[];
  /** حالة البداية التي تُمنح للمخرج الجديد، مشتقة من الخريطة. */
  baselineStatus: string;
  counts: Record<string, number>;
  /** هل تغيّر ملف الخريطة على القرص بعد آخر استيراد؟ */
  mapChangedOnDisk: boolean;
  totalLessons: number;
  totalUnits: number;
  totalTracks: number;
}

export interface Board {
  meta: BoardMeta;
  units: UnitWithLessons[];
}

export interface LessonDetail {
  lesson: {
    id: string;
    number: number;
    unitId: string;
    unitCode: string;
    unitTitle: string;
    track: string;
    title: string;
    outcome: string;
    status: string;
    body: string;
    bodySource: string | null;
    updatedAt: string | null;
  };
  outputs: OutputRow[];
  meta: BoardMeta;
}

export interface LessonPatch {
  status?: string;
  body?: string;
}

export interface OutputPatch {
  status?: string;
  notes?: string;
  link?: string;
}

export interface ImportReport {
  ok: boolean;
  mapPath: string;
  mapSha: string;
  importedAt: string;
  lessons: number;
  units: number;
  statuses: string[];
  /** الدروس التي غيّرت الخريطة حالتها عمّا كان محفوظًا. */
  statusChanges: Array<{ id: string; title: string; from: string; to: string }>;
  added: number;
}

export interface ApiError {
  error: string;
}
