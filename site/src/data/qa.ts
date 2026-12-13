/**
 * أسئلة الدرس: ملف ثالث بجوار النص، بنفس قاعدة الوسائط.
 *
 *   الدروس/الدرس-NN.md        النص
 *   الدروس/الدرس-NN.assets.md الوسائط
 *   الدروس/الدرس-NN.qa.md     الأسئلة
 *
 * الأسئلة تقيّم الفهم، لا إجابات المتدرب الست: تلك تشخيص، والدرس يقول
 * «لا يهم كم منها صحيح». كل جواب هنا مذكور في نص الدرس، ولا شيء يُخترع.
 */
import { existsSync, readFileSync } from 'node:fs';

export interface Question {
  readonly n: number;
  readonly text: string;
  readonly options: readonly string[];
  /** رقم الخيار الصحيح، يبدأ من 1. */
  readonly correct: number;
  readonly feedback: string;
}

export interface LessonQuestions {
  /** المثال المحلول، خطوة بعد خطوة. */
  readonly steps: readonly Question[];
  /** أسئلة المراجعة في نهاية الدرس. */
  readonly review: readonly Question[];
}

const GROUP = /^##\s+(المثال خطوة خطوة|المراجعة)\s*$/;
const ITEM = /^###\s+(\d+)\s*$/;
const FIELD = /^-\s+([^:]+):\s*(.+?)\s*$/;

const KEYS: Record<string, 'text' | 'options' | 'correct' | 'feedback'> = {
  'السؤال': 'text',
  'الخيارات': 'options',
  'الصحيح': 'correct',
  'التقييم': 'feedback',
};

export function parseQuestions(text: string, source: string): LessonQuestions {
  const steps: Question[] = [];
  const review: Question[] = [];
  let group: Question[] | null = null;
  let current: Record<string, string> | null = null;

  const close = (): void => {
    if (!current || !group) {
      current = null;
      return;
    }
    const n = Number(current['n'] ?? 0);
    const options = (current['options'] ?? '').split('|').map((value) => value.trim()).filter((value) => value !== '');
    const correct = Number(current['correct'] ?? 0);
    if (!current['text']) throw new Error(`${source}: سؤال بلا نص (${n}).`);
    if (options.length < 2) throw new Error(`${source}: السؤال ${n} بخيار واحد أو بلا خيارات.`);
    if (!(correct >= 1 && correct <= options.length)) {
      throw new Error(`${source}: السؤال ${n}: «الصحيح» يجب أن يكون بين 1 و${options.length}.`);
    }
    if (!current['feedback']) throw new Error(`${source}: السؤال ${n} بلا تقييم يشرح الجواب.`);
    group.push({ n, text: current['text'], options, correct, feedback: current['feedback'] });
    current = null;
  };

  for (const raw of text.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trim();
    const groupMatch = GROUP.exec(line);
    if (groupMatch) {
      close();
      group = groupMatch[1] === 'المراجعة' ? review : steps;
      continue;
    }
    const item = ITEM.exec(line);
    if (item) {
      close();
      current = { n: item[1] ?? '0' };
      continue;
    }
    const field = FIELD.exec(line);
    if (field && current) {
      const key = KEYS[(field[1] ?? '').trim()];
      if (!key) throw new Error(`${source}: حقل غير معروف «${field[1]}».`);
      current[key] = (field[2] ?? '').trim();
    }
  }
  close();

  if (steps.length === 0) throw new Error(`${source}: لا أسئلة على المثال.`);
  return { steps, review };
}

export function loadQuestions(file: string): LessonQuestions {
  return parseQuestions(readFileSync(file, 'utf8'), file.split('/').pop() ?? file);
}

export function hasQuestions(file: string): boolean {
  return existsSync(file);
}
