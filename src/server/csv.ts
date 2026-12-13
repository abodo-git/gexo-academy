/**
 * قارئ CSV بسيط بلا اعتماديات: يفهم علامات التنصيص، والفاصلة داخل الحقل،
 * وأسطر النهاية بأنواعها. الخريطة الحالية بلا تنصيص، لكن الخريطة ملف يحرّره إنسان،
 * فالقارئ يتحمّل ما قد يضيفه.
 */

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export function parseCsv(text: string): CsvTable {
  const clean = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n') {
      record.push(field);
      records.push(record);
      record = [];
      field = '';
    } else if (ch === '\r') {
      // يُتجاهل، والسطر ينتهي عند \n
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || record.length > 0) {
    record.push(field);
    records.push(record);
  }

  const nonEmpty = records.filter((r) => r.some((c) => c.trim() !== ''));
  const headerRow = nonEmpty.shift();
  if (!headerRow) return { headers: [], rows: [] };
  const headers = headerRow.map((h) => h.trim());
  const rows = nonEmpty.map((r) => {
    const padded = headers.map((_, idx) => (r[idx] ?? '').trim());
    return padded;
  });
  return { headers, rows };
}

export function rowToRecord(headers: string[], row: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((h, idx) => {
    out[h] = row[idx] ?? '';
  });
  return out;
}
