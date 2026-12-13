import { mkdirSync, writeFileSync, copyFileSync, rmSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { renderHome } from './pages/home';
import { renderMapPage } from './pages/map';
import { renderFeatures } from './pages/features';
import { renderSubscribe } from './pages/subscribe';
import { renderLesson } from './pages/lesson';
import { renderMediaPage, type MediaPageEntry } from './pages/media';
import { loadPlans } from './data/plans';
import { lessonFiles, loadLesson, type LessonDoc } from './data/lesson';
import { loadBrief, type MediaBrief } from './data/media';
import { hasQuestions, loadQuestions, type LessonQuestions } from './data/qa';
import { TOTAL_LESSONS, TOTAL_CHAPTERS, TOTAL_TRACKS, WRITTEN_LESSONS, TRACKS } from './data/map.generated';
import { designCss, resolveActive } from './design/active';

const root = join(__dirname, '..');
const outDir = join(root, 'public');
const repoRoot = join(root, '..');
const lessonsDir = join(repoRoot, 'الدروس');
const mediaDir = join(root, 'src', 'media');

const plans = loadPlans(root);
/** التصميم الفعّال: من ملفّ اللوحة إن وُجد، وإلا التصميم المشحون. مصدر واحد. */
const design = resolveActive(root);

interface BuiltLesson {
  readonly doc: LessonDoc;
  readonly brief: MediaBrief;
  readonly questions: LessonQuestions | null;
}

/**
 * الدروس المكتوبة هي ملفات الدروس/الدرس-NN.md وحدها.
 * كل درس منها له صفحة، وكل صفحة تحتاج ملف وسائط بجواره: الغياب قرار، لا سهو.
 */
function readLessons(): BuiltLesson[] {
  const built: BuiltLesson[] = [];
  for (const { n, file } of lessonFiles(lessonsDir)) {
    const name = `الدروس/${file.split('/').pop() ?? ''}`;
    const doc = loadLesson(file, name);
    if (doc.n !== n) {
      throw new Error(`${name}: رقم الملف ${n} ورقم العنوان ${doc.n} مختلفان.`);
    }
    const briefFile = join(lessonsDir, `الدرس-${String(n).padStart(2, '0')}.assets.md`);
    if (!existsSync(briefFile)) {
      throw new Error(`${name}: لا ملف وسائط بجواره (${briefFile}). اكتب فيه ما يحتاجه الدرس أو أن لا شيء.`);
    }
    const qaFile = join(lessonsDir, `الدرس-${String(n).padStart(2, '0')}.qa.md`);
    built.push({
      doc,
      brief: loadBrief(briefFile, n, mediaDir),
      questions: hasQuestions(qaFile) ? loadQuestions(qaFile) : null,
    });
  }
  return built;
}

function lessonTitle(n: number): string | null {
  for (const track of TRACKS) {
    for (const chapter of track.chapters) {
      for (const lesson of chapter.lessons) if (lesson.n === n) return lesson.title;
    }
  }
  return null;
}

const lessons = readLessons();
const lessonPages = new Set(lessons.map((entry) => entry.doc.n));

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const pages: readonly (readonly [string, string])[] = [
  ['index.html', renderHome(design)],
  ['map.html', renderMapPage(lessonPages, design)],
  ['features.html', renderFeatures(design)],
  ['subscribe.html', renderSubscribe(plans, design)],
];

for (const [name, html] of pages) writeFileSync(join(outDir, name), html, 'utf8');

for (const entry of lessons) {
  const n = entry.doc.n;
  const nextNumber = n + 1;
  const nextTitle = lessonTitle(nextNumber);
  const dir = join(outDir, 'lesson', String(n));
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, 'index.html'),
    renderLesson({
      lesson: entry.doc,
      media: entry.brief.items,
      questions: entry.questions,
      design,
      next: nextTitle === null ? null : { n: nextNumber, title: nextTitle, hasPage: lessonPages.has(nextNumber) },
    }),
    'utf8',
  );
}

const mediaEntries: MediaPageEntry[] = lessons.map((entry) => ({
  n: entry.doc.n,
  title: entry.doc.title,
  brief: entry.brief,
}));
writeFileSync(join(outDir, 'media.html'), renderMediaPage(mediaEntries, design), 'utf8');

for (const entry of lessons) {
  for (const item of entry.brief.items) {
    if (!item.built) continue;
    const from = join(mediaDir, `${item.id}.svg`);
    const to = join(outDir, item.built);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(from, to);
  }
}

// الرموز ملفّ واحد يُولَّد من العقد، والبنية ورقة أخرى: التصميم يبدّل القيم وحدها.
writeFileSync(join(outDir, 'design.css'), designCss(design.tokens), 'utf8');
writeFileSync(
  join(outDir, 'styles.css'),
  `${readFileSync(join(root, 'src', 'styles', 'fonts.css'), 'utf8')}\n${readFileSync(join(root, 'src', 'styles', 'main.css'), 'utf8')}`,
  'utf8',
);

// الخطوط المحمّلة تُنسخ مع الموقع: لا طلب إلى خادم خطوط غيره.
const fontsDir = join(root, 'src', 'fonts');
mkdirSync(join(outDir, 'fonts'), { recursive: true });
for (const name of readdirSync(fontsDir)) {
  if (!name.endsWith('.woff2')) continue;
  copyFileSync(join(fontsDir, name), join(outDir, 'fonts', name));
}

const clientFiles = ['map.js', 'lesson.js', 'progress.js'];
for (const name of clientFiles) {
  const source = join(root, 'build', 'client', name);
  if (!existsSync(source)) {
    throw new Error(`site/build/client/${name} is missing: run tsc -p site/tsconfig.client.json before this file`);
  }
  copyFileSync(source, join(outDir, name));
}

const total = pages.reduce((sum, [, html]) => sum + Buffer.byteLength(html, 'utf8'), 0);
const mediaTotal = mediaEntries.reduce((sum, entry) => sum + entry.brief.items.length, 0);
const mediaBuilt = mediaEntries.reduce(
  (sum, entry) => sum + entry.brief.items.filter((item) => item.built !== null).length,
  0,
);
// Console output is English on purpose: the Windows console mangles Arabic.
const plansLine =
  plans.state === 'panel'
    ? `prices: from the panel export ${plans.path} (generated ${plans.file?.generatedAt ?? ''})`
    : plans.state === 'sample'
      ? `prices: sample values from ${plans.path} - no panel export yet`
      : 'prices: none yet - the page says so and shows no number';

console.log(`built: ${pages.length} pages -> site/public/`);
console.log(
  `site/public: ${pages.length} pages (${(total / 1024).toFixed(1)} kB) - ` +
    `${TOTAL_LESSONS} lessons, ${TOTAL_CHAPTERS} chapters, ${TOTAL_TRACKS} tracks, ${WRITTEN_LESSONS} written`,
);
console.log(
  `lesson pages: ${lessons.length} built from ${'الدروس/'} (${lessons.map((entry) => entry.doc.n).join(', ')}) -> site/public/lesson/<n>/`,
);
console.log(`media: ${mediaTotal} declared for those lessons, ${mediaBuilt} built -> site/public/media/, review page site/public/media.html`);
console.log(plansLine);
console.log(
  design.source === 'panel'
    ? `design: "${design.name}" (${design.id}) from ${design.path}`
    : `design: shipped default "${design.name}" (${design.id}) - the panel has not saved one yet`,
);

// يقرأ الملف نفسه ليؤكد أن ما كُتب على القرص هو ما بُني، لا نسخة في الذاكرة.
const first = lessons[0];
if (first) {
  const written = readFileSync(join(outDir, 'lesson', String(first.doc.n), 'index.html'), 'utf8');
  if (!written.includes(first.doc.title)) {
    throw new Error('lesson page on disk does not carry its title');
  }
}
