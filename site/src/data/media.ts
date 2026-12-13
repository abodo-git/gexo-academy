/**
 * وسائط الدرس: ملف واحد لكل درس، بجوار نصه.
 *
 *   الدروس/الدرس-NN.md          النص (الأصل)
 *   الدروس/الدرس-NN.assets.md   الوسائط: موضع كل واحدة، وما تعلّمه، ونصها البديل، وبرومبت إنتاجها
 *
 * الموضع يُكتب بجملة واحدة مفهومة للإنسان ومقروءة للبناء:
 *   «بعد القسم 3» / «قبل القسم 2» / «داخل القسم 4» / «خارج الصفحة»
 * فإن انتقل قسم في النص، ينتقل الإعلان معه بلا صيغة ثانية تحفظ الموضع.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type PlacementWhere = 'before' | 'after' | 'inside' | 'outside';

export interface MediaPlacement {
  readonly where: PlacementWhere;
  readonly section: number | null;
  /** الجملة كما كُتبت في الملف، تُعرض في صفحة الوسائط. */
  readonly text: string;
}

export interface MediaItem {
  readonly id: string;
  readonly lesson: number;
  readonly kind: string;
  readonly placement: MediaPlacement;
  /** ما تعلّمه، بسطر واحد. للمنتج، لا للقارئ. */
  readonly teaches: string;
  /** ما سيظهر في الصفحة، بلغة القارئ. يُعرض في الموضع حين لا يكون الأصل جاهزًا. */
  readonly appears: string;
  /** تعليق الصورة حين تكون جاهزة. */
  readonly caption: string;
  readonly alt: string;
  readonly status: string;
  readonly prompt: string;
  /** مسار الأصل داخل الموقع إن كان مبنيًا، وإلا null. */
  readonly built: string | null;
}

export interface MediaBrief {
  readonly lesson: number;
  readonly house: readonly string[];
  readonly items: readonly MediaItem[];
}

const ITEM_HEAD = /^##\s+(lesson-\d+-[a-z0-9-]+)\s*$/;
const PROMPT_HEAD = /^###\s+البرومبت\s*$/;
const FIELD = /^-\s+([^:]+):\s*(.+?)\s*$/;

const FIELD_KEYS: Record<string, 'kind' | 'placement' | 'teaches' | 'appears' | 'caption' | 'alt' | 'status'> = {
  'النوع': 'kind',
  'الموضع': 'placement',
  'يعلّم': 'teaches',
  'ما سيظهر': 'appears',
  'التعليق': 'caption',
  'النص البديل': 'alt',
  'الحالة': 'status',
};

function parsePlacement(text: string): MediaPlacement {
  const inside = /(بعد|قبل|داخل)\s+القسم\s+(\d+)/.exec(text);
  if (inside) {
    const where: PlacementWhere = inside[1] === 'بعد' ? 'after' : inside[1] === 'قبل' ? 'before' : 'inside';
    return { where, section: Number(inside[2]), text };
  }
  if (text.includes('خارج الصفحة')) return { where: 'outside', section: null, text };
  throw new Error(`موضع غير مفهوم: «${text}». استعمل: بعد القسم N، قبل القسم N، داخل القسم N، خارج الصفحة.`);
}

/**
 * @param mediaDir مجلد الأصول المنتجة (site/src/media)، لمعرفة أي وسيط جاهز فعلًا.
 * @param publicBase مسار الأصل في الموقع، مثل media/lesson-01-answer-sheet.svg
 */
export function parseBrief(text: string, lesson: number, mediaDir: string, publicBase = 'media'): MediaBrief {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const house: string[] = [];
  const items: Array<Record<string, string> & { id: string; prompt: string }> = [];
  let item: (Record<string, string> & { id: string; prompt: string }) | null = null;
  let inPrompt = false;

  for (const raw of lines) {
    const line = raw.trimEnd();
    const head = ITEM_HEAD.exec(line);
    if (head) {
      item = { id: head[1] ?? '', prompt: '' };
      items.push(item);
      inPrompt = false;
      continue;
    }
    if (!item) {
      if (line.startsWith('#')) continue;
      if (line.trim() === '') continue;
      house.push(line.trim());
      continue;
    }
    if (PROMPT_HEAD.test(line)) {
      inPrompt = true;
      continue;
    }
    if (line.startsWith('## ')) {
      item = null;
      inPrompt = false;
      continue;
    }
    if (inPrompt) {
      item.prompt = item.prompt === '' ? line : `${item.prompt}\n${line}`;
      continue;
    }
    const field = FIELD.exec(line.trim());
    if (field) {
      const key = FIELD_KEYS[(field[1] ?? '').trim()];
      if (!key) throw new Error(`${item.id}: حقل غير معروف «${field[1]}».`);
      item[key] = (field[2] ?? '').trim();
      continue;
    }
    if (line.trim() === '') continue;
    throw new Error(`${item.id}: سطر خارج أي حقل: «${line.trim().slice(0, 40)}».`);
  }

  const out: MediaItem[] = items.map((entry) => {
    for (const [key, label] of Object.entries({
      kind: 'النوع',
      placement: 'الموضع',
      teaches: 'يعلّم',
      alt: 'النص البديل',
      status: 'الحالة',
    })) {
      if (!entry[key]) throw new Error(`${entry.id}: الحقل «${label}» مطلوب.`);
    }
    if (entry['prompt'].trim() === '') throw new Error(`${entry.id}: لا برومبت.`);
    const asset = join(mediaDir, `${entry.id}.svg`);
    const produced = existsSync(asset);
    if (entry['status'] === 'مبني' && !produced) {
      throw new Error(`${entry.id}: الحالة «مبني» ولا ملف ${entry.id}.svg في ${mediaDir}.`);
    }
    if (entry['status'] !== 'مبني' && produced) {
      throw new Error(`${entry.id}: الملف موجود والحالة «${entry['status']}». صحّح الحالة.`);
    }
    if (produced && !entry['caption']) throw new Error(`${entry.id}: وسيط مبني بلا تعليق.`);
    if (!produced && !entry['appears']) throw new Error(`${entry.id}: وسيط لم يُنتج، فما الذي سيظهر في موضعه؟`);
    return {
      id: entry.id,
      lesson,
      kind: entry['kind'] ?? '',
      placement: parsePlacement(entry['placement'] ?? ''),
      teaches: entry['teaches'] ?? '',
      appears: entry['appears'] ?? '',
      caption: entry['caption'] ?? '',
      alt: entry['alt'] ?? '',
      status: entry['status'] ?? '',
      prompt: entry['prompt'].trim(),
      built: produced ? `${publicBase}/${entry.id}.svg` : null,
    };
  });

  return { lesson, house, items: out };
}

export function loadBrief(file: string, lesson: number, mediaDir: string): MediaBrief {
  return parseBrief(readFileSync(file, 'utf8'), lesson, mediaDir);
}
