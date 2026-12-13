/**
 * نص الدرس في المستودع هو الأصل الوحيد.
 *
 * الملف: الدروس/الدرس-NN.md، بستة أقسام ثابتة كما في الدروس/القالب.md.
 * يقرأه بناء الموقع هنا ويحوّله إلى صفحة، وتكتبه اللوحة في الملف نفسه.
 * لا نسخة ثانية في أي مكان: إن اختلف الاثنان، فالملف هو الصواب.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export interface LessonMeta {
  readonly label: string;
  readonly value: string;
}

export interface LessonSection {
  readonly n: number;
  readonly title: string;
  readonly paras: readonly string[];
  readonly items: readonly string[];
}

export interface LessonNote {
  readonly label: string;
  readonly text: string;
}

export interface LessonDoc {
  readonly n: number;
  readonly title: string;
  readonly meta: readonly LessonMeta[];
  readonly sections: readonly LessonSection[];
  readonly steps: readonly string[];
  readonly tasks: readonly string[];
  readonly criteriaLead: string;
  readonly criteria: readonly string[];
  readonly mistake: readonly string[];
  readonly question: string | null;
  readonly notes: readonly LessonNote[];
  /** مسار الملف بالنسبة إلى جذر المستودع، كما يُعرض في الصفحات الداخلية. */
  readonly source: string;
}

const FILE_NAME = /^الدرس-(\d{2})\.md$/;
const SECTION = /^##\s+(\d+)\.\s*(.+?)\s*$/;
const DERIVED = /^##\s+المخرجات المشتقة\s*$/;
const META = /^-\s+\*\*(.+?):\*\*\s*(.+?)\s*$/;
const NOTE = />\s*\*\*([^*]+?):\*\*/g;
const QUESTION = /^\*\*سؤال الثواني الثلاث:\*\*\s*(.+?)\s*$/;
const BULLET = /^-\s+(.+?)\s*$/;
const ORDERED = /^\d+\.\s+(.+?)\s*$/;

/** ملفات الدروس الموجودة فعلًا، مرتّبة برقم الدرس. */
export function lessonFiles(lessonsDir: string): Array<{ n: number; file: string }> {
  const found: Array<{ n: number; file: string }> = [];
  for (const name of readdirSync(lessonsDir)) {
    const match = FILE_NAME.exec(name);
    if (!match) continue;
    const n = Number(match[1]);
    found.push({ n, file: join(lessonsDir, name) });
  }
  return found.sort((a, b) => a.n - b.n);
}

function blocks(lines: readonly string[]): Array<{ kind: 'p' | 'items'; lines: string[] }> {
  const out: Array<{ kind: 'p' | 'items'; lines: string[] }> = [];
  let kind: 'p' | 'items' | null = null;
  let buffer: string[] = [];

  const flush = (): void => {
    if (buffer.length === 0) return;
    const joined =
      kind === 'items'
        ? buffer.map((line) => BULLET.exec(line)?.[1] ?? ORDERED.exec(line)?.[1] ?? line)
        : [buffer.join(' ')];
    out.push({ kind: kind ?? 'p', lines: joined });
    buffer = [];
    kind = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '') {
      flush();
      continue;
    }
    const thisKind: 'p' | 'items' = BULLET.test(trimmed) || ORDERED.test(trimmed) ? 'items' : 'p';
    if (kind !== null && thisKind !== kind) flush();
    kind = thisKind;
    buffer.push(trimmed);
  }
  flush();
  return out;
}

/**
 * يحوّل ملف درس إلى بنية الصفحة. يرفض أي ملف لا يطابق القالب:
 * قسم ناقص أو مهام بلا عدد يعني أن الصفحة ستُبنى نصفها، وذلك أسوأ من فشل صريح.
 */
export function parseLesson(text: string, source: string): LessonDoc {
  const lines = text.replace(/\r\n/g, '\n').split('\n');

  const headingLine = lines.find((line) => line.startsWith('# '));
  if (!headingLine) throw new Error(`${source}: لا عنوان للدرس.`);
  const heading = headingLine.replace(/^#\s+/, '').trim();
  const headingNumber = /^الدرس\s+(\d+)\s*[:：]\s*(.+)$/.exec(heading);
  if (!headingNumber) throw new Error(`${source}: العنوان ليس بصيغة «الدرس N: …».`);
  const n = Number(headingNumber[1]);
  const title = (headingNumber[2] ?? '').trim();

  const meta: LessonMeta[] = [];
  const sections: LessonSection[] = [];
  const tail: string[] = [];
  let current: { n: number; title: string; body: string[] } | null = null;
  let inDerived = false;

  for (const line of lines) {
    if (DERIVED.test(line.trim())) {
      inDerived = true;
      continue;
    }
    if (inDerived) continue;

    const section = SECTION.exec(line.trim());
    if (section) {
      if (current) sections.push({ n: current.n, title: current.title, ...split(current.body) });
      current = { n: Number(section[1]), title: (section[2] ?? '').trim(), body: [] };
      continue;
    }

    const trimmed = line.trim();
    // سؤال الثواني الثلاث وملاحظات الاعتماد ليست من متن القسم، ولو جاءت بعده.
    if (QUESTION.test(trimmed) || trimmed.startsWith('>')) {
      tail.push(trimmed);
      continue;
    }

    if (current) {
      if (trimmed === '---') continue;
      current.body.push(line);
      continue;
    }

    const metaMatch = META.exec(line.trim());
    if (metaMatch) {
      meta.push({ label: (metaMatch[1] ?? '').trim(), value: (metaMatch[2] ?? '').trim() });
      continue;
    }
    if (line.trim() !== '' && !line.startsWith('# ')) tail.push(line.trim());
  }
  if (current) sections.push({ n: current.n, title: current.title, ...split(current.body) });

  const at = (num: number): LessonSection | undefined => sections.find((section) => section.n === num);
  const steps = at(2)?.items ?? [];
  const tasks = at(4)?.items ?? [];
  const success = at(5);
  const criteria = success?.items ?? [];
  const criteriaLead = success?.paras[0] ?? 'أنجزت الدرس إذا:';
  const mistake = at(6)?.paras ?? [];

  const questionLine = tail.map((line) => QUESTION.exec(line)).find((match) => match !== null);
  const notes = parseNotes(tail.filter((line) => line.startsWith('>')));

  if (sections.length !== 6) {
    throw new Error(`${source}: ${sections.length} أقسام، والقالب ستة.`);
  }
  if (tasks.length === 0) throw new Error(`${source}: القسم 4 بلا مهام.`);
  if (steps.length === 0) throw new Error(`${source}: القسم 2 بلا خطوات.`);
  if (criteria.length === 0) throw new Error(`${source}: القسم 5 بلا معيار نجاح.`);

  return {
    n,
    title,
    meta,
    sections,
    steps,
    tasks,
    criteriaLead,
    criteria,
    mistake,
    question: questionLine?.[1]?.trim() ?? null,
    notes,
    source,
  };
}

function split(body: readonly string[]): { paras: string[]; items: string[] } {
  const paras: string[] = [];
  const items: string[] = [];
  for (const block of blocks(body)) {
    if (block.kind === 'items') items.push(...block.lines);
    else paras.push(...block.lines);
  }
  return { paras, items };
}

/**
 * الملاحظات في آخر الدرس: كل واحدة تبدأ بـ «> **عنوان:**».
 * قد تأتي في سطر واحد أو في سطرين، فتُقرأ ككتلة واحدة ثم تُقسَّم بعناوينها.
 */
function parseNotes(lines: readonly string[]): LessonNote[] {
  const quote = lines.join(' ').trim();
  if (quote === '') return [];
  const notes: LessonNote[] = [];
  const matches = Array.from(quote.matchAll(NOTE));
  matches.forEach((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1]?.index ?? quote.length : quote.length;
    const text = quote.slice(start, end).trim();
    if (text !== '') notes.push({ label: (match[1] ?? '').trim(), text });
  });
  return notes;
}

export function loadLesson(file: string, source: string): LessonDoc {
  return parseLesson(readFileSync(file, 'utf8'), source);
}
