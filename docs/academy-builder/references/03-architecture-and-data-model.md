# 03 — البنية ونموذج البيانات

## هيكل المشروع (تطبيق Next.js واحد، وحدات حسب المجال)

```
src/
├── app/
│   ├── [locale]/(public)/        الرئيسية، الخريطة، المسار، الاشتراك، المميزات، التحقق من الشهادة
│   ├── [locale]/(learn)/         لوحتي، مشغّل الدرس، التحدّي، الحساب
│   ├── [locale]/(admin)/admin/   لوحة الإدارة (محمية بدور)
│   └── api/webhooks/[provider]/  مستقبِلات webhook (الدفع)
├── modules/                      كل مجال وحدة مستقلة
│   ├── catalog/     tracks, chapters, skills
│   ├── lessons/     lessons, versions, outputs, linter
│   ├── learning/    progress, proofs
│   ├── assessment/  quizzes, questions, attempts, challenges
│   ├── community/   qa, ratings, reviews
│   ├── billing/     products, prices, subscriptions, entitlements, providers/
│   ├── users/       profiles, roles
│   └── media/       assets, uploads
│      كل وحدة: schema.ts (Drizzle) · types.ts (Zod) · service.ts · policy.ts · actions.ts · components/
├── content/blocks/               سجلّ كتل المحتوى (انظر 05)
├── lib/                          auth, db, can, i18n, env, logger, rate-limit, email
├── design/                       tokens.css, مكوّنات أساسية
└── config/                       brand.ts, features.ts
drizzle/                          الهجرات
tests/                            unit, integration, e2e
docs/decisions.md                 سجلّ القرارات
```

**قاعدة الطبقات:** `الواجهة ← actions ← services ← db`. لا تستعلم قاعدة البيانات من مكوّن واجهة. الصلاحية (`policy.ts`) تُفحص داخل `service.ts`، فلا يمكن تجاوزها بمسار جديد.

## الجداول

> الأعمدة المشتركة: `id (uuid)`, `created_at`, `updated_at`، والحذف الناعم `deleted_at` حيث يُذكر. أسماء الجداول بالإنجليزية والجمع.

### المستخدمون والأدوار
| الجدول | الأعمدة الرئيسية |
|---|---|
| `profiles` | `user_id`, `display_name`, `avatar_url`, `locale`, `timezone` |
| `user_roles` | `user_id`, `role` (`learner`,`support`,`reviewer`,`editor`,`admin`,`owner`) — المتعلّم هو الافتراضي ضمنًا |

### الفهرس
| الجدول | الأعمدة الرئيسية |
|---|---|
| `tracks` | `slug` (فريد), `title`, `summary`, `icon`, `position`, `status`, `deleted_at` |
| `chapters` | `track_id`, `slug`, `title`, `position`, `status` |
| `skills` | `slug`, `title`, `description` |
| `lessons` | `chapter_id`, `slug`, `title`, `summary`, `position`, `est_minutes`, `status`, `access` (`free`,`paid`), `current_version_id`, `published_at`, `scheduled_at` |
| `lesson_versions` | `lesson_id`, `version` (int), `content` (jsonb, مصدَّق)، `change_note`, `created_by` — فريد `(lesson_id, version)` |
| `lesson_skills` | `lesson_id`, `skill_id` |
| `lesson_outputs` | `lesson_id`, `kind` (`page`,`summary_image`,`short_clip`,`video`), `status`, `url` |
| `media_assets` | `kind`, `url`, `alt_text` (إلزامي للصور), `width`, `height`, `bytes`, `uploaded_by` |

### التعلّم والتقييم
| الجدول | الأعمدة الرئيسية |
|---|---|
| `progress` | `user_id`, `lesson_id`, `state`, `steps_done` (smallint[]), `last_step`, `started_at`, `completed_at` — فريد `(user_id, lesson_id)` |
| `proofs` | `user_id`, `lesson_id`, `kind`, `payload` (jsonb), `file_path`, `status` (`submitted`,`auto_ok`,`needs_review`,`accepted`,`redo`), `reviewer_id`, `feedback` |
| `assessments` | `owner_type` (`lesson`,`chapter`), `owner_id`, `kind` (`criteria`,`proof`,`quiz`,`challenge`), `config` (jsonb), `pass_rule` (jsonb) |
| `questions` | `bank_id`, `type`, `body` (jsonb), `answer` (jsonb), `explanation`, `difficulty`, `tags`, `archived_at` |
| `assessment_questions` | `assessment_id`, `question_id`, `position`, `points` |
| `attempts` | `user_id`, `assessment_id`, `answers` (jsonb), `result` (`pass`,`redo`), `score`, `feedback` (jsonb), `revisit_lesson_ids` (uuid[]), `submitted_at` |
| `certificates` | `user_id`, `track_id`, `serial` (فريد), `verify_code`, `issued_at` |

### المجتمع
| الجدول | الأعمدة الرئيسية |
|---|---|
| `qa_posts` | `lesson_id`, `user_id`, `parent_id` (null للسؤال), `body`, `is_accepted`, `status` (`visible`,`hidden`,`flagged`), `votes_count` |
| `qa_votes` | `post_id`, `user_id` — فريد معًا |
| `ratings` | `user_id`, `lesson_id`, `helpful` (bool), `stars` (1–5 اختياري), `tags` (text[]), `stuck_step` (smallint اختياري), `comment` — فريد `(user_id, lesson_id)` |
| `reviews` | `user_id`, `track_id`, `stars`, `body`, `status` — يُسمح فقط لمن أنجز نسبة من المسار |

### التجارة
| الجدول | الأعمدة الرئيسية |
|---|---|
| `products` | `type` (`subscription`,`bundle`,`one_time`), `slug`, `title`, `description`, `status`, `grants` (jsonb: `{all:true}` أو `{tracks:[…]}` أو `{lessons:[…]}`) |
| `prices` | `product_id`, `currency`, `amount_minor` (int), `interval` (`month`,`year`,`once`), `trial_days`, `provider_refs` (jsonb), `active`, `valid_from`, `valid_to` — **لا يُعدَّل المبلغ بعد أول عملية شراء** |
| `coupons` | `code` (فريد), `kind` (`percent`,`amount`), `value`, `applies_to` (jsonb), `max_redemptions`, `expires_at` |
| `subscriptions` | `user_id`, `price_id`, `provider`, `provider_sub_id` (فريد), `status`, `current_period_end`, `cancel_at_period_end` |
| `orders` | `user_id`, `price_id`, `provider`, `provider_payment_id` (فريد), `amount_minor`, `currency`, `status`, `refunded_minor` |
| `entitlements` | `user_id`, `source` (`subscription`,`purchase`,`grant`,`coupon`), `source_id`, `grants` (jsonb), `starts_at`, `ends_at` |
| `webhook_events` | `provider`, `event_id` (فريد مع provider), `payload`, `processed_at`, `error` |

### النظام
| الجدول | الأعمدة الرئيسية |
|---|---|
| `audit_log` | `actor_id`, `action`, `entity`, `entity_id`, `diff` (jsonb), `ip_hash`, `at` — إضافة فقط |
| `settings` | `key`, `value` (jsonb) — أعلام الميزات والنصوص القابلة للتحرير؛ **لا أسرار هنا** |
| `events` | `user_id` (اختياري), `name`, `props` (jsonb), `at` — أحداث تجميعية من الطرف الأول فقط |

## حالات الدرس (آلة حالات)
`draft → in_review → published → archived`، ومن `in_review` إلى `scheduled → published` عند حلول الموعد. العودة من `published` إلى `draft` ممنوعة؛ أي تعديل ينشئ **نسخة جديدة** في `draft` تُنشر فتحلّ محل `current_version_id`. المتعلّمون يرون النسخة المنشورة دائمًا حتى تُنشر الجديدة.

## الوصول: مصدر واحد
```sql
-- يُستدعى من الخادم فقط (ومن سياسات RLS إن استعملت Supabase)
create function has_access(p_user uuid, p_lesson uuid) returns boolean as $$
  select
    exists (select 1 from lessons l where l.id = p_lesson and l.access = 'free')
    or exists (
      select 1 from entitlements e
      join lessons l on l.id = p_lesson
      join chapters c on c.id = l.chapter_id
      where e.user_id = p_user
        and e.starts_at <= now() and (e.ends_at is null or e.ends_at > now())
        and ( (e.grants->>'all')::boolean is true
              or e.grants->'tracks'  ? c.track_id::text
              or e.grants->'lessons' ? p_lesson::text )
    );
$$ language sql stable;
```
تعدّل الـ webhooks جدول `entitlements` فقط؛ لا شيء آخر يمنح وصولًا. أضف اختبارًا لكل مصدر (`subscription`, `purchase`, `grant`, `coupon`) ولحالات الانتهاء.

## استراتيجية العرض والتخزين المؤقت
- **ثابت/ISR:** الرئيسية، الخريطة، المسار، الاشتراك، وصفحة الدرس العامة (العنوان والملخّص وأول فقرة لـ SEO).
- **ديناميكي:** نص الدرس المدفوع، لوحتي، الإدارة. يُفحص `has_access` على الخادم قبل إرسال المحتوى.
- عند نشر درس: `revalidateTag('lesson:<id>')` و`revalidateTag('catalog')`.

## قواعد البيانات العامة
- فهارس: `(chapter_id, position)`، `(user_id, lesson_id)`، `lessons(status, published_at)`، وفهرس GIN لعمود البحث.
- الهجرات تراجعية حيث أمكن، ولا تُعدَّل هجرة طُبّقت.
- نسخ احتياطي يومي واختبار استعادة دوري.
- **بذر البيانات (`seed`)**: ثلاثة دروس نموذجية موسومة `sample: true` تظهر في بيئة التطوير فقط.
