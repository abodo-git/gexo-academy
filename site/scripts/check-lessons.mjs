/**
 * بوابة صفحات الدروس.
 *
 * تفحص الملف المبني نفسه، لا النية: لكل درس مكتوب صفحة، وفيها نص الدرس كاملًا،
 * ومهام بعددها في الملف، ووسائط في مواضعها المعلنة، ولا شيء من قسم المخرجات،
 * ولا أرقام هندية، ولا نص مؤقت.
 *
 * تُشغَّل بعد البناء: node site/scripts/check-lessons.mjs
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = join(here, '..');
const repoRoot = join(siteRoot, '..');
const lessonsDir = join(repoRoot, 'الدروس');
const publicDir = join(siteRoot, 'public');

const problems = [];
const note = (message) => problems.push(message);

const LESSON_FILE = /^الدرس-(\d{2})\.md$/;
/** الأرقام الهندية (U+0660..U+0669)، مكتوبة برموزها لا بحروفها. */
const EASTERN = new RegExp(`[${String.fromCharCode(0x660)}-${String.fromCharCode(0x669)}]`);
const files = readdirSync(lessonsDir).filter((name) => LESSON_FILE.test(name)).sort();
if (files.length === 0) note('لا ملفات دروس في الدروس/.');

let tasksTotal = 0;
let mediaTotal = 0;

for (const name of files) {
  const n = Number(LESSON_FILE.exec(name)[1]);
  const source = readFileSync(join(lessonsDir, name), 'utf8').replace(/\r\n/g, '\n');
  const body = source.split(/^## المخرجات المشتقة$/m)[0] ?? source;

  const page = join(publicDir, 'lesson', String(n), 'index.html');
  if (!existsSync(page)) {
    note(`الدرس ${n}: لا صفحة مبنية في ${page}.`);
    continue;
  }
  const html = readFileSync(page, 'utf8');

  // العنوان
  const title = /^#\s+الدرس\s+\d+\s*[:：]\s*(.+)$/m.exec(body)?.[1]?.trim();
  if (!title) note(`الدرس ${n}: لا عنوان في الملف.`);
  else if (!html.includes(escapeHtml(title))) note(`الدرس ${n}: العنوان ليس في الصفحة.`);

  // المهام: عددها في الملف يجب أن يساوي عدد بطاقاتها في الصفحة
  const taskSection = /^##\s+4\.\s*(.+)$/m.exec(body);
  if (!taskSection) note(`الدرس ${n}: لا قسم «جرّب أنت».`);
  const tasks = Array.from(body.matchAll(/^\d+\.\s+(.+)$/gm)).map((match) => match[1].trim());
  const cards = Array.from(html.matchAll(/class="task" data-task="(\d+)"/g)).length;
  if (tasks.length !== cards) note(`الدرس ${n}: ${tasks.length} مهمة في الملف و${cards} بطاقة في الصفحة.`);
  for (const task of tasks) {
    if (!html.includes(escapeHtml(task))) note(`الدرس ${n}: مهمة ليست في الصفحة: «${task.slice(0, 40)}».`);
  }
  tasksTotal += cards;

  // معيار النجاح: ثلاثة أسطر
  const crit = Array.from((/^##\s+5\..*$/ms.exec(body)?.[0] ?? '').matchAll(/^-\s+(.+)$/gm)).map((m) =>
    m[1].trim(),
  );
  if (crit.length === 0) note(`الدرس ${n}: لا معيار نجاح.`);
  for (const line of crit) {
    if (!html.includes(escapeHtml(line))) note(`الدرس ${n}: سطر معيار النجاح ليس في الصفحة: «${line.slice(0, 40)}».`);
  }

  // قسم المخرجات للمنتج، لا للقارئ
  const derived = /^## المخرجات المشتقة$/m.test(source);
  if (derived) {
    for (const marker of ['المخرجات المشتقة', 'الشاشة: ورقة بيضاء']) {
      if (html.includes(marker)) note(`الدرس ${n}: قسم المخرجات ظاهر في الصفحة («${marker}»).`);
    }
  }

  // الوسائط
  const briefFile = join(lessonsDir, `الدرس-${String(n).padStart(2, '0')}.assets.md`);
  if (!existsSync(briefFile)) {
    note(`الدرس ${n}: لا ملف وسائط بجواره.`);
  } else {
    const brief = readFileSync(briefFile, 'utf8');
    const items = Array.from(brief.matchAll(/^##\s+(lesson-\d+-[a-z0-9-]+)\s*$/gm)).map((m) => m[1]);
    const placements = Array.from(brief.matchAll(/^-\s+الموضع:\s*(.+)$/gm)).map((m) => m[1].trim());
    if (items.length !== placements.length) note(`الدرس ${n}: عدد الوسائط لا يطابق عدد المواضع.`);
    items.forEach((id, index) => {
      const where = placements[index] ?? '';
      const inPage = html.includes(`id="${id}"`);
      if (where.includes('خارج الصفحة')) {
        if (inPage) note(`الدرس ${n}: «${id}» خارج الصفحة وظهر فيها.`);
      } else if (!inPage) {
        note(`الدرس ${n}: «${id}» ليس في صفحته.`);
      }
      // الوسيط المبني يُخدم من media/، وغيره يُعلن موضعه في الصفحة (أو يُعلن أنه خارجها).
      if (!existsSync(join(publicDir, 'media', `${id}.svg`)) && !html.includes(`id="${id}"`) && !where.includes('خارج الصفحة')) {
        note(`الدرس ${n}: «${id}» بلا أصل وبلا موضع.`);
      }
    });
    mediaTotal += items.length;

    // صفحة الوسائط تعرض كل برومبت
    const mediaPage = join(publicDir, 'media.html');
    if (!existsSync(mediaPage)) note('لا صفحة وسائط مبنية.');
    else {
      const mediaHtml = readFileSync(mediaPage, 'utf8');
      for (const id of items) {
        if (!mediaHtml.includes(`id="${id}"`)) note(`صفحة الوسائط لا تعرض «${id}».`);
      }
    }
  }

  // الأسئلة: كل سؤال في الملف ظاهر في الصفحة، وبعددها
  const qaFile = join(lessonsDir, `الدرس-${String(n).padStart(2, '0')}.qa.md`);
  if (existsSync(qaFile)) {
    const qa = readFileSync(qaFile, 'utf8');
    const questions = Array.from(qa.matchAll(/^-\s+السؤال:\s*(.+)$/gm)).map((m) => m[1].trim());
    const rendered = Array.from(html.matchAll(/data-qa-item="/g)).length;
    if (questions.length !== rendered) note(`الدرس ${n}: ${questions.length} سؤالًا في الملف و${rendered} في الصفحة.`);
    for (const question of questions) {
      if (!html.includes(escapeHtml(question))) note(`الدرس ${n}: سؤال ليس في الصفحة: «${question.slice(0, 40)}».`);
    }
    if (!html.includes('class="qa-right"')) note(`الدرس ${n}: لا جواب ظاهر لمن يقرأ بلا جافاسكربت.`);
  }

  // أرقام هندية ونص مؤقت
  if (EASTERN.test(html)) note(`الدرس ${n}: أرقام هندية في الصفحة.`);
  for (const junk of ['لوريم', 'lorem', 'هنا نص', 'TODO', 'TBD']) {
    if (html.includes(junk)) note(`الدرس ${n}: نص مؤقت («${junk}»).`);
  }

  // التفاعل موجود فعلًا: صندوق لكل مهمة، وزر «لا أعرف كيف»، ومعيار النجاح
  const boxes = Array.from(html.matchAll(/data-answer="\d+"/g)).length;
  if (boxes !== cards) note(`الدرس ${n}: ${cards} مهمة و${boxes} صندوق إجابة.`);
  if (!html.includes('data-noknow="1"')) note(`الدرس ${n}: لا زر «لا أعرف كيف».`);
  if (!html.includes('data-crit="1"')) note(`الدرس ${n}: لا معيار نجاح قابل للتأشير.`);
  if (!html.includes('lesson.js')) note(`الدرس ${n}: لا سكربت للصفحة.`);
}

function escapeHtml(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL ${problem}`);
  process.exit(1);
}

console.log(
  `OK lessons: ${files.length} lesson page(s), ${tasksTotal} tasks with answer boxes, ${mediaTotal} media declared, media page complete`,
);
