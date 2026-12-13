// Builds src/data/map.generated.ts from the lesson map in the repository root.
// الوحدات/خريطة-الدروس.csv and .md are the only copy: there is no second copy to drift.
// Console output is English on purpose: the Windows console mangles Arabic.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

// Where the numbers come from, so a reader can follow them back.
const SOURCE = {
  repo: 'this repository',
  csv: 'الوحدات/خريطة-الدروس.csv',
  md: 'الوحدات/خريطة-الدروس.md',
};

/** محلّل CSV صغير: يفهم علامات التنصيص، ويكفي هذا الملف. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"') { quoted = true; continue; }
    if (c === ',') { row.push(field); field = ''; continue; }
    if (c === '\r') continue;
    if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; continue; }
    field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '').trim() !== '');
}

/** تحدّي كل فصل مكتوب في نسخة md. المفتاح مثل «1.1». */
function parseChallenges(md) {
  const out = new Map();
  let key = null;
  for (const line of md.split('\n')) {
    const h = /^###\s+الفصل\s+([0-9.]+)\s*:/.exec(line);
    if (h) { key = h[1]; continue; }
    const c = /^\*\*تحدّي الفصل:\*\*\s*(.+)$/.exec(line.trim());
    if (c && key) out.set(key, c[1].trim());
  }
  return out;
}

const guideDir = join(root, '..', 'الوحدات');
const csvText = readFileSync(join(guideDir, 'خريطة-الدروس.csv'), 'utf8').replace(/^\uFEFF/, '');
const mdText = readFileSync(join(guideDir, 'خريطة-الدروس.md'), 'utf8').replace(/^\uFEFF/, '');
const challenges = parseChallenges(mdText);

const rows = parseCsv(csvText);
const header = rows.shift();
const want = ['الرقم', 'المسار', 'الفصل', 'عنوان الدرس', 'ما تخرج به', 'الحالة'];
if (!header || header.join('|') !== want.join('|')) {
  throw new Error('The map columns changed: ' + JSON.stringify(header));
}

const tracks = [];
const trackByName = new Map();
let previousN = 0;

for (const r of rows) {
  const n = Number(r[0]);
  const trackName = (r[1] ?? '').trim();
  const chapterName = (r[2] ?? '').trim();
  const title = (r[3] ?? '').trim();
  const outcome = (r[4] ?? '').trim();
  const status = (r[5] ?? '').trim();
  if (!Number.isInteger(n) || n <= previousN) throw new Error('Lesson numbering is not continuous at: ' + JSON.stringify(r));
  if (!title || !outcome) throw new Error('Lesson with no title or no outcome: ' + n);
  previousN = n;

  let track = trackByName.get(trackName);
  if (!track) {
    track = { key: String(tracks.length + 1), name: trackName, chapters: [] };
    tracks.push(track);
    trackByName.set(trackName, track);
  }
  let chapter = track.chapters.find((c) => c.name === chapterName);
  if (!chapter) {
    const m = /^([0-9]+(?:\.[0-9]+)?)\s*(.*)$/.exec(chapterName);
    const key = m ? m[1] : String(track.chapters.length + 1);
    const label = m ? m[2].trim() : chapterName;
    chapter = { key, name: chapterName, label: label || chapterName, lessons: [], challenge: challenges.get(key) ?? null };
    track.chapters.push(chapter);
  }
  chapter.lessons.push({ n, title, outcome, status });
}

for (const t of tracks) {
  for (const c of t.chapters) {
    // الفصل الذي يحمل اسم المسار لا يحتاج عنوانًا مكرّرًا في الصفحة.
    c.isTrackLevel = c.label === t.name;
  }
}

const lessons = tracks.flatMap((t) => t.chapters.flatMap((c) => c.lessons));
const statuses = [...new Set(lessons.map((l) => l.status))].sort();
const written = lessons.filter((l) => l.status === 'مكتوب').length;

const data = {
  SOURCE,
  TOTAL_LESSONS: lessons.length,
  TOTAL_CHAPTERS: tracks.reduce((s, t) => s + t.chapters.length, 0),
  TOTAL_TRACKS: tracks.length,
  WRITTEN_LESSONS: written,
  STATUS_VOCAB: statuses,
  TRACKS: tracks.map((t) => ({
    key: t.key,
    name: t.name,
    lessonCount: t.chapters.reduce((s, c) => s + c.lessons.length, 0),
    chapters: t.chapters.map((c) => ({
      key: c.key,
      label: c.label,
      isTrackLevel: c.isTrackLevel,
      challenge: c.challenge,
      lessons: c.lessons,
    })),
  })),
};

const banner = `// Generated file. Do not edit by hand: edit ${SOURCE.csv} in the repository root,
// then run npm run build. Source: ${SOURCE.repo}.
/* eslint-disable */
`;

const body = `${banner}
export interface Lesson {
  readonly n: number;
  readonly title: string;
  readonly outcome: string;
  readonly status: string;
}

export interface Chapter {
  readonly key: string;
  readonly label: string;
  readonly isTrackLevel: boolean;
  readonly challenge: string | null;
  readonly lessons: readonly Lesson[];
}

export interface Track {
  readonly key: string;
  readonly name: string;
  readonly lessonCount: number;
  readonly chapters: readonly Chapter[];
}

export const SOURCE = ${JSON.stringify(data.SOURCE, null, 2)} as const;
export const TOTAL_LESSONS = ${data.TOTAL_LESSONS};
export const TOTAL_CHAPTERS = ${data.TOTAL_CHAPTERS};
export const TOTAL_TRACKS = ${data.TOTAL_TRACKS};
export const WRITTEN_LESSONS = ${data.WRITTEN_LESSONS};
export const STATUS_VOCAB: readonly string[] = ${JSON.stringify(data.STATUS_VOCAB)};
export const TRACKS: readonly Track[] = ${JSON.stringify(data.TRACKS, null, 2)};
`;

writeFileSync(join(root, 'src', 'data', 'map.generated.ts'), body, 'utf8');
console.log(
  `map.generated.ts: ${data.TOTAL_LESSONS} lessons, ${data.TOTAL_CHAPTERS} chapters, ${data.TOTAL_TRACKS} tracks, ` +
    `${data.WRITTEN_LESSONS} written, ${statuses.length} statuses, ${[...challenges.keys()].length} chapter challenges`,
);
