/**
 * تقدّم المتدرب، محفوظ في المتصفح وحده.
 *
 * لا حساب ولا خادم ولا تتبّع: ما يكتبه المتدرب لا يغادر جهازه.
 * المفتاح واحد، ولكل درس مفتاح داخله برقمه.
 */

export interface LessonProgress {
  /** عدد الإجابات المكتوبة، ومنها «لا أعرف كيف». */
  written: number;
  /** عدد المهام في الدرس. */
  total: number;
  /** الخطوات المعلّمة، بأرقامها. */
  steps: number[];
  /** الإجابة لكل مهمة، بمفتاح رقم المهمة. */
  answers: Record<string, string>;
  /** «أرسلتها» و«عرفت من أين ستبدأ»: يعلّمهما المتدرب بنفسه. */
  sent: boolean;
  knows: boolean;
  start: string;
  /** اكتمل معيار النجاح كله. */
  done: boolean;
}

const KEY = 'gexo.progress.v1';

type Store = Record<string, LessonProgress>;

export function storageWorks(): boolean {
  try {
    const probe = 'gexo.probe';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function readStore(): Store {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed === null || typeof parsed !== 'object') return {};
    return parsed as Store;
  } catch {
    return {};
  }
}

export function readLesson(n: number): LessonProgress | null {
  const entry = readStore()[String(n)];
  if (!entry || typeof entry !== 'object') return null;
  return entry;
}

export function writeLesson(n: number, state: LessonProgress): void {
  try {
    const store = readStore();
    store[String(n)] = state;
    window.localStorage.setItem(KEY, JSON.stringify(store));
  } catch {
    /* المتصفح يمنع التخزين: الصفحة تعمل، والتقدّم لا يبقى. */
  }
}

export function emptyProgress(total: number): LessonProgress {
  return { written: 0, total, steps: [], answers: {}, sent: false, knows: false, start: '', done: false };
}

/** عدد الإجابات المكتوبة من حالة محفوظة. */
export function countWritten(answers: Record<string, string>): number {
  return Object.values(answers).filter((value) => value.trim() !== '').length;
}
