/**
 * The database schema: auth tables (owned by the auth library) and the academy's
 * own tables. snake_case in SQL, camelCase in TypeScript.
 *
 * Spec rules that live here:
 * - the learner is the implicit default role, so `user_roles` is empty for most people;
 * - no secret is ever stored in a table; secrets are env only.
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/** Auth library core tables. Table and column names are fixed by the library. */
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  /** Set by the second-factor plugin when an account enrols a TOTP secret. */
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  image: text('image'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)],
);

/**
 * Which sessions have proved the second factor.
 *
 * The session cookie proves the mailbox, not the person: an enrolled account's session is worth nothing until a
 * code has been given on it, and a row here is the record that it was. A session with no row is held at the verify
 * page, and `getActor` withholds its roles - the same shape as the enrolment grace, so no capability has to
 * remember a second check.
 *
 * The row goes when the session goes: a new sign-in is a new session, and it has to prove itself again.
 */
export const sessionSecondFactor = pgTable('session_second_factor', {
  sessionId: text('session_id')
    .primaryKey()
    .references(() => session.id, { onDelete: 'cascade' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
});

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

/** learner, support, reviewer, editor, admin, owner. Learner is implicit. */
export const roleEnum = pgEnum('role', ['learner', 'support', 'reviewer', 'editor', 'admin', 'owner']);

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    displayName: text('display_name'),
    avatarUrl: text('avatar_url'),
    locale: text('locale').notNull().default('ar'),
    timezone: text('timezone').notNull().default('Africa/Cairo'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('profiles_user_id_key').on(table.userId)],
);

export const userRoles = pgTable(
  'user_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: roleEnum('role').notNull(),
    grantedBy: text('granted_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('user_roles_user_role_key').on(table.userId, table.role),
    index('user_roles_role_idx').on(table.role),
  ],
);

/** Catalogue statuses, one machine per table. published is the only one a learner sees. */
export const contentStatus = pgEnum('content_status', ['draft', 'in_review', 'published', 'archived']);

export const lessonAccess = pgEnum('lesson_access', ['free', 'paid']);

export const tracks = pgTable(
  'tracks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    icon: text('icon'),
    position: integer('position').notNull().default(0),
    status: contentStatus('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [uniqueIndex('tracks_slug_key').on(table.slug)],
);

export const chapters = pgTable(
  'chapters',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    trackId: uuid('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    position: integer('position').notNull().default(0),
    status: contentStatus('status').notNull().default('draft'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('chapters_track_slug_key').on(table.trackId, table.slug),
    index('chapters_position_idx').on(table.trackId, table.position),
  ],
);

export const skills = pgTable(
  'skills',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
  },
  (table) => [uniqueIndex('skills_slug_key').on(table.slug)],
);

export const lessonKind = pgEnum('lesson_kind', ['lesson', 'challenge']);

export const lessons = pgTable(
  'lessons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull().default(''),
    position: integer('position').notNull().default(0),
    estMinutes: integer('est_minutes').notNull().default(0),
    /** A lesson teaches; a challenge is the chapter's task. One table, one proof path. */
    kind: lessonKind('kind').notNull().default('lesson'),
    status: contentStatus('status').notNull().default('draft'),
    access: lessonAccess('access').notNull().default('free'),
    /** A placeholder lesson: written to exercise the player, not real content. */
    sample: boolean('sample').notNull().default(false),
    /** The version a learner reads. Replaced only when a new version is published. */
    currentVersionId: uuid('current_version_id'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('lessons_chapter_slug_key').on(table.chapterId, table.slug),
    index('lessons_position_idx').on(table.chapterId, table.position),
    index('lessons_status_idx').on(table.status, table.publishedAt),
  ],
);

export const lessonVersions = pgTable(
  'lesson_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    /** The Lesson object, validated by Zod before it gets here. */
    content: jsonb('content').notNull(),
    /** The LMD markdown this version was built from, kept so a person can edit the
     *  lesson in the editor without losing the source it came from. The importer and the
     *  editor write the same text through the same pipeline; the object above is derived. */
    source: text('source'),
    changeNote: text('change_note'),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('lesson_versions_lesson_version_key').on(table.lessonId, table.version)],
);

/**
 * The last ten saves of a draft, kept where nobody but the writer can reach them.
 *
 * `lesson_versions` cannot hold this: a draft's version is rewritten in place on every save
 * ("the draft is rewritten where it is"), so it has no stable history to go back to. This
 * table is written by one module (`content/revisions.ts`) and read by the editor page alone:
 * no learner query, no catalogue count and no search touches it, and a source-scan guard in
 * that module fails if a second reader appears.
 */
/**
 * Every administrative change, with who did it, when, and what it touched.
 *
 * Written by one module (`admin/audit.ts`) and read by `admin` and `owner` alone. A row says what
 * changed and by whom; it never holds the content itself, so reading the log cannot leak a draft.
 */
/** The seven question types from `references/05`, one enum so the database refuses a typo. */
export const questionKind = pgEnum('question_kind', [
  'single',
  'multiple',
  'true-false',
  'short',
  'order',
  'match',
  'numeric',
]);

/**
 * The question bank: questions belong to a lesson, in an order, and their answer lives in
 * `payload` - which never leaves the server. A page is given `publicQuestion(...)` instead.
 */
export const questions = pgTable(
  'questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
    kind: questionKind('kind').notNull(),
    prompt: text('prompt').notNull(),
    /** The question as `assessment/questions.ts` reads it, answer included. */
    payload: jsonb('payload').notNull(),
    explanation: text('explanation'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('questions_lesson_position_key').on(table.lessonId, table.position)],
);

/** Every attempt, right or wrong: the record a person learns from and a report counts. */
export const questionAttempts = pgTable(
  'question_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => questions.id, { onDelete: 'cascade' }),
    correct: boolean('correct').notNull(),
    /** What the person answered, so a wrong answer can be read back. */
    answer: jsonb('answer').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('question_attempts_user_idx').on(table.userId, table.questionId, table.createdAt)],
);

/**
 * An uploaded image, by the key a block refers to. The bytes live on disk; the row is the proof of
 * what they are - the type sniffed from the first bytes, the size, and who uploaded them.
 */
export const assets = pgTable(
  'assets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The block's `assetId`: lowercase words, unique, and the only thing a lesson names. */
    key: text('key').notNull(),
    kind: text('kind').notNull(),
    mime: text('mime').notNull(),
    byteSize: integer('byte_size').notNull(),
    createdBy: text('created_by'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('assets_key_key').on(table.key)],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: text('actor_id'),
    actorEmail: text('actor_email').notNull(),
    /** What kind of change: `lesson.publish`, `lesson.unpublish`, `role.grant`, `role.revoke`. */
    action: text('action').notNull(),
    /** The row it touched, by id, so the log can be joined back when the row still exists. */
    entityId: text('entity_id'),
    /** One line a person reads: which lesson, which role, which person. */
    summary: text('summary').notNull(),
    /** The before and after that matter for this action, when there are any. */
    detail: jsonb('detail'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_log_created_idx').on(table.createdAt),
    index('audit_log_action_idx').on(table.action),
  ],
);

export const lessonDraftRevisions = pgTable(
  'lesson_draft_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    /** The LMD text exactly as the writer submitted it, after the linter accepted it. */
    source: text('source').notNull(),
    savedBy: text('saved_by').notNull(),
    savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('lesson_draft_revisions_lesson_idx').on(table.lessonId, table.savedAt)],
);

export const lessonSkills = pgTable(
  'lesson_skills',
  {
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    skillId: uuid('skill_id')
      .notNull()
      .references(() => skills.id, { onDelete: 'cascade' }),
  },
  (table) => [uniqueIndex('lesson_skills_pair_key').on(table.lessonId, table.skillId)],
);

export const progressState = pgEnum('progress_state', ['in_progress', 'completed']);

/**
 * One row per learner per lesson. Progress lives here and nowhere else: no
 * localStorage, no cookie, because a person who signs in on a second device has the
 * same lesson open and must see the same ticks.
 *
 * `steps_done` holds step ids, not positions. Ref 03 sketches it as smallint[]; ids are
 * what the importer keeps stable across re-imports, and a position would move under a
 * learner the first time a step was inserted above it.
 */
export const progress = pgTable(
  'progress',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    state: progressState('state').notNull().default('in_progress'),
    stepsDone: text('steps_done').array().notNull().default([]),
    lastStep: text('last_step'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('progress_user_lesson_key').on(table.userId, table.lessonId)],
);

export const proofStatus = pgEnum('proof_status', [
  'submitted',
  'auto_ok',
  'needs_review',
  'accepted',
  'redo',
]);

/**
 * One row per proof a learner submits. The status is the whole story: `auto_ok` means
 * a mechanical check passed and nobody looked, `accepted` means a person accepted it,
 * and those are never the same thing.
 */
export const proofs = pgTable(
  'proofs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    /** What the learner sent: a note, a link, a classification choice. */
    payload: jsonb('payload').notNull(),
    /** Where the file lives, as the storage module named it. */
    filePath: text('file_path'),
    fileBytes: integer('file_bytes'),
    fileMime: text('file_mime'),
    status: proofStatus('status').notNull().default('submitted'),
    reviewerId: text('reviewer_id'),
    feedback: text('feedback'),
    /** The checklist items a reviewer marked as missing, kept as the words they read.
     *  Text rather than indexes: an index moves when a lesson is edited, and the learner
     *  must read what was actually refused. */
    missingCriteria: jsonb('missing_criteria').notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('proofs_user_lesson_key').on(table.userId, table.lessonId),
    index('proofs_status_idx').on(table.status),
  ],
);

export const schema = {
  user,
  session,
  account,
  verification,
  profiles,
  userRoles,
  tracks,
  chapters,
  skills,
  lessons,
  lessonVersions,
  lessonSkills,
  progress,
  proofs,
};

/** What is sold, what it costs, and the codes that change the price.
 *
 *  Ref 08's model: a Product carries what it grants, a Price is an immutable snapshot in one currency
 *  (amounts are integers in the minor unit - piastres, cents - never a float), and a Coupon is a
 *  percentage or a fixed amount, never both. A price that changes is a new row, so a customer who
 *  already bought stays on the row they bought. */
export const productKind = pgEnum('product_kind', ['subscription', 'bundle', 'one_time']);
export const priceInterval = pgEnum('price_interval', ['month', 'year', 'once']);

export const products = pgTable(
  'products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    kind: productKind('kind').notNull().default('subscription'),
    /** What buying this opens: the slugs of the tracks or the whole catalogue. */
    grants: jsonb('grants').notNull().default({ tracks: [] }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('products_slug_key').on(table.slug)],
);

export const prices = pgTable(
  'prices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /** ISO 4217, three letters. */
    currency: text('currency').notNull(),
    /** The minor unit, as an integer: 19900 is 199.00 EGP. */
    amountMinor: integer('amount_minor').notNull(),
    interval: priceInterval('interval').notNull().default('month'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('prices_product_currency_interval_key').on(table.productId, table.currency, table.interval),
  ],
);

export const coupons = pgTable(
  'coupons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull(),
    /** One of the two, never both: a percentage, or an amount in a currency. */
    percentOff: integer('percent_off'),
    amountOffMinor: integer('amount_off_minor'),
    currency: text('currency'),
    maxRedemptions: integer('max_redemptions'),
    redemptions: integer('redemptions').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('coupons_code_key').on(table.code)],
);

/** Every webhook we accepted, recorded once.
 *
 *  Ref 08's mandatory test: a replayed webhook must not double an entitlement or an order. The unique
 *  index on (provider, event id) is what makes that true at the database, not in a comment: the second
 *  delivery inserts nothing, and the handler answers 200 without applying anything twice. */
export const billingEvents = pgTable(
  'billing_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: text('provider').notNull(),
    eventId: text('event_id').notNull(),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('billing_events_provider_event_key').on(table.provider, table.eventId)],
);

/** What a person may read, and why. The single source of access: nothing else decides it. */
export const entitlements = pgTable(
  'entitlements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The learner, by the address they sign in with (the actor's identity in this build). */
    userId: text('user_id').notNull(),
    /** `subscription`, `purchase` or `grant` - ref 08 names these three, plus a coupon's effect. */
    source: text('source').notNull(),
    sourceId: text('source_id').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('entitlements_source_key').on(table.source, table.sourceId)],
);

/** One row per payment the provider told us about.
 *
 *  Ref 08's invoice here is this row plus the provider's own receipt: a PDF we generated would be a
 *  second, weaker record of something the provider is the authority on. The unique index on
 *  (provider, payment_id) is what makes a replayed webhook leave one payment, not two. */
export const paymentStatus = pgEnum('payment_status', ['succeeded', 'refunded', 'failed']);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: text('provider').notNull(),
    paymentId: text('payment_id').notNull(),
    userId: text('user_id').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull(),
    status: paymentStatus('status').notNull().default('succeeded'),
    priceId: text('price_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('payments_provider_payment_key').on(table.provider, table.paymentId)],
);

/** A question on a lesson, and the answers under it.
 *
 *  One table, one level: `parentId` points at the question an answer belongs to, and an answer is a row
 *  with a parent. Ref 10's phase 6 asks for questions, answers, acceptance, votes and moderation; this is
 *  the shape all of them fit, so the later columns do not need a second table.
 *
 *  `acceptedAnswerId` lives on the question rather than a flag on the answer: a question has at most one
 *  accepted answer, and a flag on the answer would let two rows both claim it. */
export const lessonQuestions = pgTable(
  'lesson_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id'),
    body: text('body').notNull(),
    acceptedAnswerId: uuid('accepted_answer_id'),
    hidden: boolean('hidden').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('lesson_questions_lesson_idx').on(table.lessonId, table.createdAt)],
);

/** One notification, for one person, about one thing that happened to their words.
 *
 *  Phase 6 asks for notifications on the Q&A path. The row is written by the same function that accepts an
 *  answer, so the notification cannot exist without the event that caused it, and `readAt` is the only
 *  column that changes afterwards. */
export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    actorId: text('actor_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    questionId: uuid('question_id'),
    lessonId: uuid('lesson_id'),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('notifications_user_idx').on(table.userId, table.createdAt)],
);

/** One rating per person per lesson: the stars, whether it helped, and where they got stuck.
 *
 *  Ref 10's phase 6 asks for «تقييم الدرس (مفيد/أين تعثّرت/نجوم)» and one acceptance rule: «لا نجوم عامة
 *  تحت الحد الأدنى للأصوات». The unique index is what makes a person's rating a rating rather than a vote
 *  they can repeat, and `stuckStepId` is the step id from the lesson, not a position, so an edit that
 *  inserts a step above it does not move the answer. */
export const lessonRatings = pgTable(
  'lesson_ratings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    lessonId: uuid('lesson_id')
      .notNull()
      .references(() => lessons.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    stars: integer('stars').notNull(),
    useful: boolean('useful').notNull(),
    stuckStepId: text('stuck_step_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('lesson_ratings_lesson_user_key').on(table.lessonId, table.userId)],
);

/** One vote per person per answer: +1, -1, or no row at all.
 *
 *  The unique index is the rule - a person's opinion of an answer is one value, not a stream of presses - and
 *  a press on the direction already chosen deletes the row, which is how "undo my vote" is spelled without a
 *  second column. */
export const questionVotes = pgTable(
  'question_votes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => lessonQuestions.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    value: integer('value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('question_votes_question_user_key').on(table.questionId, table.userId)],
);

/** One review per person per track: the stars, and what they said about the whole path.
 *
 *  Ref 10's phase 6 asks for «مراجعات المسارات» beside the lesson rating, and the same acceptance rule applies
 *  to the stars - no public average under a minimum - so this table carries the same shape as `lesson_ratings`
 *  with the track instead of the lesson, and the unique index makes a review a review rather than a stream. */
export const trackReviews = pgTable(
  'track_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    trackId: uuid('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    stars: integer('stars').notNull(),
    body: text('body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('track_reviews_track_user_key').on(table.trackId, table.userId)],
);

/** The serial numbers a certificate carries, in issue order: a certificate is a numbered document, and a
 *  number that a database sequence hands out is the only kind that cannot repeat or skip silently. */
export const certificateSerial = pgSequence('certificate_serial_seq');

/**
 * A certificate: a person finished a track, and can prove it with a public code.
 *
 * The holder's name is a snapshot, because a certificate is a record of a moment: renaming the account later
 * must not rewrite a document someone already has. The code is what the public page is keyed on - short,
 * unguessable enough not to be enumerable, and carrying nothing about the person who holds it.
 */
export const certificates = pgTable(
  'certificates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Nullable on purpose: a certificate is a document issued at a moment, and deleting the account must not
     *  turn a code a stranger already holds into a 404. The row stays, the link to the person goes. */
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    trackId: uuid('track_id')
      .notNull()
      .references(() => tracks.id, { onDelete: 'cascade' }),
    serial: integer('serial').notNull().default(sql`nextval('certificate_serial_seq')`),
    code: text('code').notNull(),
    holderName: text('holder_name').notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('certificates_user_track_key').on(table.userId, table.trackId),
    uniqueIndex('certificates_code_key').on(table.code),
    uniqueIndex('certificates_serial_key').on(table.serial),
  ],
);

/**
 * The second factor's own table, in the shape better-auth's `twoFactor` plugin writes.
 *
 * A secret per enrolled account, and the backup codes that let a person back in when the phone is gone. Both are
 * returned to the person once and never read back out: `returned: false` in the plugin's schema is the same rule
 * this table keeps by not having a reader anywhere in the app.
 */
export const twoFactor = pgTable(
  'two_factor',
  {
    // The plugin mints its own id (a random string, not a uuid), so the column is text and has no default.
    id: text('id').primaryKey(),
    secret: text('secret').notNull(),
    backupCodes: text('backup_codes').notNull(),
    /** The plugin's own bookkeeping: whether the secret was proved once at enrolment, and the attempt counter and
     *  lockout it keeps so a six-digit code cannot be guessed by trying. */
    verified: boolean('verified').notNull().default(false),
    failedVerificationCount: integer('failed_verification_count').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    /**
     * The last thirty-second step this account's code was accepted for.
     *
     * A code is valid for every submission inside its window, so accepting one without recording the step leaves it
     * usable by anyone who saw it - for the rest of the window, and again on the next page that asks. The caller
     * writes this with a conditional update (`where last_used_step is null or last_used_step < step`), so two
     * simultaneous submissions of the same code are a race the database settles rather than a read-then-write.
     */
    lastUsedStep: bigint('last_used_step', { mode: 'number' }),
    /** How many backup codes are left, so a person can see when to mint a new set. The hashes are the authority;
     *  this is the count the screens show. */
    backupCodesRemaining: integer('backup_codes_remaining').notNull().default(0),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('two_factor_secret_idx').on(table.secret), index('two_factor_user_idx').on(table.userId)],
);
