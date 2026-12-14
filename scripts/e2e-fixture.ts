/**
 * The lesson the publishing specs are allowed to touch, created in the gate's own database.
 *
 * It is not a file in `content/lessons`: a lesson there is part of the world every other spec
 * counts, and one spec's fixture would then change another spec's number - which is exactly
 * how `chain.spec` broke on "أكملت ١ من ٤" when the fixture lived in the corpus. It goes
 * through the same import path, so it is a real lesson with a real version.
 *
 * `tests/unit/publish-specs.test.ts` fails if a spec publishes anything else.
 */
import './load-env.ts';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const source = `---
id: zz-publish-fixture
title: درس العيّنة للنشر
track: test-fixtures
track_title: عيّنات الاختبار
chapter: publish
chapter_title: النشر
order: 1
minutes: 5
access: free
skills: [goal-setting]
summary: درس عيّنة وحده في مسار مسودّة، تنشره مواصفات المحرّر وتُوقفه.
sample: true
---

## اقرأ

:::callout{tone=note}
درس عيّنة للاختبار: لا يظهر لزائر إلا في اللحظة التي تنشره فيها مواصفة، ثم تُوقفه.
:::

نصّ العيّنة موجود ليُحرَّر ويُنشر ويُوقَف داخل اختبار واحد.

:::now
افتح المحرّر واقرأ هذا الدرس.
:::

## نفّذ

### افتحه في المحرّر
من صفحة المحتوى، لا من رابط مباشر.

### غيّر سطرًا واحدًا
سطرًا واحدًا يكفي ليكتب المحرّر نسخة جديدة.

### احفظ النسخة
ثم انظر إلى الحالة: ما زالت مسودّة.

### انشره ثم أوقفه
النشر يجعل الصفحة حقيقية، والإيقاف يعيدها ٤٠٤.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا كما تركته.
- [ ] الملف مفتوح ويُقرأ
- [ ] الحالة بعد الحفظ مسودّة

## تحقّق

- أنجزتها إذا حُفظت نسخة جديدة.
- أنجزتها إذا ظهر الدرس للزائر بعد النشر فقط.
- أنجزتها إذا عاد ٤٠٤ بعد الإيقاف.
`;

const built = buildLesson(source);
if (!built.frontmatter || !built.lesson) {
  const codes = built.issues.map((issue) => issue.code).join(', ');
  throw new Error('the publish fixture does not build: ' + codes);
}
const outcome = await importLesson(built.frontmatter, built.lesson, {
  source,
  createdBy: 'gate',
  changeNote: 'the publishing specs need a lesson of their own',
});
console.log(
  'fixture: ' +
    outcome.slug +
    ' v' +
    outcome.version +
    ' (' +
    (outcome.isNewLesson ? 'created' : 'updated') +
    ')',
);
process.exit(0);
