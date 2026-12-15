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
import { eq } from 'drizzle-orm';
import { buildLesson } from '../src/content/lmd/lesson.ts';
import { lessonDraftRevisions, lessons, questions, user } from '../src/db/schema.ts';
import { db } from '../src/lib/db.ts';
import { publishLesson } from '../src/modules/content/publication.ts';
import { importLesson } from '../src/modules/lessons/import.ts';

const publishSource = `---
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

/** A second fixture, for the draft-revision specs: the same track, so no count of the real
 *  catalogue ever sees it, and a lesson of its own so two specs never write the same rows. */
const revisionSource = `---
id: zz-revision-fixture
title: درس العيّنة للمراجعات
track: test-fixtures
track_title: عيّنات الاختبار
chapter: revisions
chapter_title: المراجعات
order: 1
minutes: 4
access: free
skills: [goal-setting]
summary: درس عيّنة وحده، تحفظه مواصفة المراجعات مرّات ثم تستعيد نسخة سابقة.
sample: true
---

## اقرأ

:::callout{tone=note}
درس عيّنة للاختبار: كل حفظ يترك مراجعة، وآخر عشر تبقى.
:::

:::image{assetId=fixture-cover alt="صورة العيّنة للمراجعات" caption="صورة مخزّنة بمفتاح، لا رابط خارجي."}
:::

:::compare{beforeAssetId=fixture-before afterAssetId=fixture-after beforeLabel="قبل" afterLabel="بعد" caption="الشاشة نفسها قبل التعديل وبعده."}
:::

:::hotspot{assetId=fixture-hotspot}
- x=25 y=30 | زر القائمة | يفتح قائمة التنقّل.
- x=75 y=60 | شارة الحالة | تُظهر حالة الاتصال.
:::

:::flashcards
- ما المقصود بالهدف؟ :: جملة فيها فعل ورقم وموعد.
- كم خطوة يكفي أن تبدأ بها؟ :: خطوة واحدة هذا الأسبوع.
:::

:::match
- الهدف = جملة فيها رقم
- الموعد = تاريخ محدّد
:::

:::order
- اكتب الجملة
- أضف الرقم
- حدّد الموعد
:::

:::checklist
- فتحت التقويم
- كتبت موعدًا واحدًا
:::

:::reveal{label="افتح التلميح"}
::::callout{tone=tip}
التلميح داخل الإظهار: ابدأ بخطوة واحدة.
::::
:::

:::now
افتح المحرّر واحفظ نسخة، ثم انظر إلى قائمة المراجعات.
:::

نصّ متغيّر: token1

:::quiz-inline
أيّ خيار هو الصحيح في درس العيّنة؟
- [ ] الخيار الخاطئ
- [x] الخيار الصحيح
> الصحيح هو الثاني، وهذا تفسير لا يظهر إلا بعد التسليم.
:::

## نفّذ

### اكتب سطرًا
سطر واحد يكفي ليكتب المحرّر مراجعة.

### احفظ النسخة
ثم انظر إلى «مراجعات المسودّة» في أسفل الصفحة.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا كما تركته.
- [ ] الملف مفتوح ويُقرأ
- [ ] الحالة بعد الحفظ مسودّة

## تحقّق

- أنجزتها إذا ظهرت الحفظة في القائمة.
- أنجزتها إذا لم يتغيّر الدرس بعد الاستعادة حتى تحفظ.
- أنجزتها إذا بقي عدد النسخ كما هو بعد الاستعادة.
`;

/** A paid lesson, for the entitlement specs: the same shape as the others, `access: paid`. It lives in
 *  the fixture track, so no catalogue count ever sees it. */
/** A free lesson the Q&A specs can read as a learner. It is published by the gate like the paid one,
 *  so no spec has to publish it: the corpus lessons are drafts, and a learner is refused on a draft. */
const qaSource = `---
id: zz-qa-fixture
title: درس أسئلة العيّنة
track: test-fixtures
track_title: عيّنات الاختبار
chapter: qa
chapter_title: الأسئلة
order: 1
minutes: 3
access: free
skills: [qa-sample]
summary: درس عيّنة مجاني، يتساءل عليه المتعلّمون.
---

## اقرأ

:::callout{tone=note}
درس عيّنة للأسئلة: اقرأه ثم اسأل على خطوة منه.
:::

:::now
افتح صفحة الدرس.
:::

## نفّذ

### اسأل
سؤال واحد يكفي.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا.
- [ ] الملف مفتوح

## تحقّق

- أنجزتها إذا ظهر.
- أنجزتها إذا حُفظ.
- أنجزتها إذا بقي العدد.
`;

/** A lesson published in a track the catalogue shows, for the search spec.
 *
 *  Every other fixture lives in the fixture track, which readers never see, so a search hit was not
 *  reachable end to end: the spec could only prove that a draft is refused. This one is in a visible track on
 *  purpose, and the catalogue's anonymous specs name it instead of counting rows, because a total is the
 *  assertion that breaks for a reason unrelated to the change.
 */
const searchSource = `---
id: zz-search-fixture
title: درس عيّنة البحث
track: search-fixture
track_title: مسار العيّنة للبحث
chapter: search
chapter_title: البحث
order: 1
minutes: 2
access: free
skills: [search-sample]
summary: درس عيّنة منشور في مسار ظاهر، ليجده الباحث بكلمة من نصّه.
---

## اقرأ

:::callout{tone=note}
درس عيّنة للبحث: هو الدرس المنشور الوحيد في مسار ظاهر.
:::

الميزانية الشهرية الواضحة تجعل الهدف رقمًا لا أمنية.

:::now
اكتب كلمة في صندوق البحث.
:::

## نفّذ

### ابحث
كلمة واحدة تكفي.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا.
- [ ] الملف مفتوح

## تحقّق

- أنجزتها إذا وجدته في البحث بكلمة من نصّه.
- أنجزتها إذا لم يظهر أي درس مسودّة بجانبه.
- أنجزتها إذا فتح الرابط صفحته.
`;

const paidSource = `---
id: zz-paid-fixture
title: درس مدفوع للعيّنة
track: test-fixtures
track_title: عيّنات الاختبار
chapter: paid
chapter_title: المدفوع
order: 1
minutes: 3
access: paid
skills: [paid-sample]
summary: درس عيّنة مدفوع، يفتحه استحقاق حيّ فقط.
sample: true
---

## اقرأ

:::callout{tone=note}
هذا الدرس مدفوع: لا يقرأه إلا من له استحقاق حيّ.
:::

:::now
افتح صفحة الاشتراك.
:::

## نفّذ

### افتحه
سطر واحد يكفي.

## أثبت

:::proof{kind=file accept=".txt" maxMB=2 review=manual}
أرسل ملفًا واحدًا.
- [ ] الملف مفتوح

## تحقّق

- أنجزتها إذا ظهر.
- أنجزتها إذا حُفظ.
- أنجزتها إذا بقي العدد.
`;

for (const [source, note] of [
  [publishSource, 'the publishing specs need a lesson of their own'],
  [revisionSource, 'the revision specs need a lesson of their own'],
  [paidSource, 'the entitlement specs need a paid lesson of their own'],
  [qaSource, 'the Q&A specs need a lesson a learner can read'],
  [searchSource, 'the search spec needs a published lesson in a visible track'],
] as const) {
  const built = buildLesson(source);
  if (!built.frontmatter || !built.lesson) {
    const codes = built.issues.map((issue) => issue.code).join(', ');
    throw new Error(`a fixture does not build (${codes}): ${note}`);
  }
  const outcome = await importLesson(built.frontmatter, built.lesson, {
    source,
    createdBy: 'gate',
    changeNote: note,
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
}
// The paid fixture is published before any spec runs, by the same writer an owner uses. It used to be
// published by the spec that reads it, which meant opening the editor page - 96.6s at the gate's own
// p99 - to prove something editor.spec already proves. Publishing here keeps that state produced by
// the app's own code path, so the entitlement spec measures against a state the app can reach.
const ownerRow = await db
  .select({ id: user.id, email: user.email })
  .from(user)
  .where(eq(user.email, 'owner@sample.invalid'))
  .limit(1);
if (!ownerRow[0]) throw new Error('the seeded owner is missing, so the fixtures cannot be published');
const owner = { id: ownerRow[0].id, email: ownerRow[0].email, roles: ['owner'] as const };
for (const slug of ['zz-paid-fixture', 'zz-qa-fixture', 'zz-search-fixture']) {
  const row = await db.select({ id: lessons.id }).from(lessons).where(eq(lessons.slug, slug)).limit(1);
  if (!row[0]) throw new Error(`the fixture ${slug} was not imported`);
  const result = await publishLesson({ ...owner, roles: [...owner.roles] }, row[0].id);
  if (!result.ok) throw new Error(`the fixture ${slug} did not publish: ${result.reason}`);
  console.log(`fixture: ${slug} published by the owner path`);
}

// One question on the revision fixture, so the gate can read the bank over the wire: the public
// shape must carry no answer, and marking must happen on the server.
const lessonRow = await db
  .select({ id: lessons.id })
  .from(lessons)
  .where(eq(lessons.slug, 'zz-revision-fixture'))
  .limit(1);
if (lessonRow[0]) {
  await db
    .insert(questions)
    .values({
      lessonId: lessonRow[0].id,
      position: 1,
      kind: 'single',
      prompt: 'أيّ خيار هو الصحيح في بنك الأسئلة؟',
      payload: { kind: 'single', options: ['الخيار الخاطئ', 'الخيار الصحيح'], answer: 1 },
      explanation: 'الصحيح هو الثاني، وهذا التفسير لا يصل إلا بعد التسليم.',
    })
    .onConflictDoNothing();
  // A short answer, so the gate proves the Arabic normaliser over the wire and not only in a unit
  // test: the accepted spelling is 'مدرسة' and the learner types 'مدرسه'.
  await db
    .insert(questions)
    .values({
      lessonId: lessonRow[0].id,
      position: 2,
      kind: 'short',
      prompt: 'اكتب الكلمة التي تعني school بالعربية.',
      payload: { kind: 'short', accepted: ['مدرسة'] },
    })
    .onConflictDoNothing();
  console.log('fixture: two questions on zz-revision-fixture');

  // Nine older saves, so the revision spec proves the ten-cap with three page saves instead of
  // twelve. Twelve form round trips took 120s inside the gate and timed out; the cap is about the
  // table, not about how many times a browser can press a button.
  await db.insert(lessonDraftRevisions).values(
    Array.from({ length: 9 }, (_, index) => ({
      lessonId: lessonRow[0]?.id ?? '',
      source: `---\nid: zz-revision-fixture\ntitle: درس العيّنة للمراجعات\n---\n\nنصّ متغيّر: seed-${index}\n`,
      savedBy: 'gate',
    })),
  );
  console.log('fixture: nine older saves on zz-revision-fixture');
}

process.exit(0);
