/**
 * استيراد خريطة الدروس من ملف CSV.
 * الخريطة هي الأصل للحالة: مفردات الحالة تُقرأ منها ولا تُكتب هنا.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseCsv, rowToRecord } from './csv.js';

export interface MapLesson {
  id: string;
  number: number;
  unitId: string;
  track: string;
  title: string;
  outcome: string;
  status: string;
}

export interface MapUnit {
  id: string;
  code: string;
  title: string;
  track: string;
  position: number;
}

export interface MapSeed {
  path: string;
  sha: string;
  units: MapUnit[];
  lessons: MapLesson[];
  /** مفردات الحالة من الخريطة، الأكثر شيوعًا أولًا. */
  statuses: string[];
  /** حالة البداية لأي صفّ جديد: الحالة التي عليها أكثر الدروس. */
  baselineStatus: string;
}

const COL = {
  number: 'الرقم',
  track: 'المسار',
  unit: 'الفصل',
  title: 'عنوان الدرس',
  outcome: 'ما تخرج به',
  status: 'الحالة',
} as const;

export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/** «1.1 رتّب ملفاتك وشاركها» ← الرمز 1.1 والاسم بقيته. */
function splitUnitLabel(label: string): { code: string; title: string } {
  const trimmed = label.trim();
  const match = /^(\d+(?:\.\d+)?)\s+(.*)$/.exec(trimmed);
  if (match) {
    return { code: match[1] ?? trimmed, title: (match[2] ?? '').trim() || trimmed };
  }
  return { code: trimmed, title: trimmed };
}

export async function readMap(mapPath: string): Promise<MapSeed> {
  let raw: string;
  try {
    raw = await readFile(mapPath, 'utf8');
  } catch {
    throw new Error(`لم أستطع قراءة ملف الخريطة: ${mapPath}`);
  }

  const { headers, rows } = parseCsv(raw);
  const missing = Object.values(COL).filter((name) => !headers.includes(name));
  if (missing.length > 0) {
    throw new Error(
      `الخريطة لا تحمل الأعمدة المتوقعة. الناقص: ${missing.join('، ')}. الموجود: ${headers.join('، ')}`,
    );
  }

  const units: MapUnit[] = [];
  const unitByLabel = new Map<string, MapUnit>();
  const lessons: MapLesson[] = [];
  const statusOrder: string[] = [];
  const statusCount = new Map<string, number>();
  const seenNumbers = new Set<number>();

  for (const row of rows) {
    const rec = rowToRecord(headers, row);
    const number = Number.parseInt(rec[COL.number] ?? '', 10);
    if (!Number.isFinite(number)) continue;
    if (seenNumbers.has(number)) {
      throw new Error(`رقم الدرس ${number} مكرر في الخريطة.`);
    }
    seenNumbers.add(number);

    const unitLabel = rec[COL.unit] ?? '';
    let unit = unitByLabel.get(unitLabel);
    if (!unit) {
      const { code, title } = splitUnitLabel(unitLabel);
      unit = {
        id: `U${units.length + 1}`,
        code,
        title,
        track: rec[COL.track] ?? '',
        position: units.length,
      };
      units.push(unit);
      unitByLabel.set(unitLabel, unit);
    }

    const status = (rec[COL.status] ?? '').trim();
    if (status) {
      if (!statusCount.has(status)) statusOrder.push(status);
      statusCount.set(status, (statusCount.get(status) ?? 0) + 1);
    }

    lessons.push({
      id: String(number),
      number,
      unitId: unit.id,
      track: rec[COL.track] ?? '',
      title: rec[COL.title] ?? '',
      outcome: rec[COL.outcome] ?? '',
      status,
    });
  }

  if (lessons.length === 0) {
    throw new Error('الخريطة قرأت صفر درسًا. تحقّق من الملف.');
  }

  lessons.sort((a, b) => a.number - b.number);
  const statuses = [...statusOrder].sort((a, b) => {
    const diff = (statusCount.get(b) ?? 0) - (statusCount.get(a) ?? 0);
    return diff !== 0 ? diff : statusOrder.indexOf(a) - statusOrder.indexOf(b);
  });

  return {
    path: mapPath,
    sha: sha256(raw),
    units,
    lessons,
    statuses,
    baselineStatus: statuses[0] ?? '',
  };
}
