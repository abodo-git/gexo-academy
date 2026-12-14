/**
 * The lesson schema: one source of truth for what a lesson is. The linter builds
 * on this, it does not sit beside it, and the importer validates with it before
 * anything reaches the database.
 *
 * Two shapes, deliberately different:
 * - LmdFrontmatter is the authoring artifact and carries the nine fields the
 *   importer needs to place a lesson from the file alone.
 * - Lesson is what gets stored in lesson_versions.content. It does not repeat what
 *   the database already holds, so there is no second copy to drift.
 */
import { z } from 'zod';
import { Block, SHIPPED_BLOCKS } from '@/content/blocks/registry';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase words separated by hyphens');

export const LmdFrontmatter = z.object({
  id: slug,
  title: z.string().min(1).max(120),
  /** Slugs are what the database keys on; these are what a learner reads. */
  track: slug,
  track_title: z.string().min(1).max(80).optional(),
  chapter: slug,
  chapter_title: z.string().min(1).max(80).optional(),
  order: z.number().int().min(1),
  minutes: z.number().int().min(1).max(60),
  access: z.enum(['free', 'paid']),
  skills: z.array(slug).min(1).max(6),
  summary: z.string().min(1).max(300),
  /**
   * True for a placeholder lesson written to exercise the player. It is a field
   * rather than a sentence in the body because a sentence cannot be checked: the
   * editor who replaces the body would have to remember to delete the note too.
   */
  sample: z.boolean().optional(),
  /** `challenge` makes this file the chapter's task instead of one of its lessons. */
  kind: z.enum(['lesson', 'challenge']).optional(),
});

export type LmdFrontmatter = z.infer<typeof LmdFrontmatter>;

export const PROOF_KINDS = [
  'file',
  'setting',
  'message',
  'recording',
  'classification',
  'screenshot',
  'link',
  'text',
] as const;

export type ProofKind = (typeof PROOF_KINDS)[number];

/** Where the platform can judge without reading content. Everything else is self
 *  or manual; `auto` on a screenshot would be a claim nobody checked. */
export const AUTO_REVIEW_KINDS: readonly ProofKind[] = ['classification', 'link', 'file'];

export const Proof = z
  .object({
    kind: z.enum(PROOF_KINDS),
    prompt: z.string().min(1).max(400),
    /** Required when kind is file: a lesson that asks for a spreadsheet must not
     *  accept a PNG. Types are extensions or mime types, lowercased. */
    accept: z
      .object({
        types: z.array(z.string().min(1).max(40)).min(1).max(10),
        maxMB: z.number().int().min(1).max(25),
      })
      .optional(),
    checklist: z.array(z.string().min(1).max(140)).min(1).max(6),
    /** Where each criterion can be fixed: the lesson's slug, or null when no lesson does.
     *  Same order as `checklist`; a criterion without a lesson says so rather than
     *  linking nowhere. */
    revisit: z
      .array(
        z.object({
          criterion: z.string().min(1).max(140),
          lessonSlug: z.string().min(1).max(120).nullable(),
        }),
      )
      .max(6)
      .optional(),
    /**
     * Who decides the proof passes. `auto` is legal only where the platform checks
     * something real: a classification against its answer key, or that a link opens
     * on an approved host, or that a file's type and size match `accept`. The last
     * two are preconditions rather than judgements of the work, so they end at
     * auto_ok and never at accepted. Ref 05 carries the table.
     */
    review: z.enum(['self', 'auto', 'manual']),
  })
  .superRefine((proof, ctx) => {
    if (proof.kind === 'file' && !proof.accept) {
      ctx.addIssue({ code: 'custom', path: ['accept'], message: 'kind=file requires accept and maxMB' });
    }
    if (proof.review === 'auto' && !AUTO_REVIEW_KINDS.includes(proof.kind)) {
      ctx.addIssue({
        code: 'custom',
        path: ['review'],
        message: 'review=auto is only legal for classification, link and file',
      });
    }
  });

export const Step = z.object({
  /** Optional in the format; the importer assigns it on first import. */
  id: z.string().min(1).max(60).optional(),
  title: z.string().min(1).max(80),
  blocks: z.array(Block).min(1).max(12),
  hint: z.array(Block).max(4).optional(),
});

export const CRITERION_PREFIX = 'أنجزتها إذا';

export const Criterion = z.string().min(1).max(160);

export const Lesson = z.object({
  schemaVersion: z.literal(1),
  /** The title is part of what a learner reads, so it is part of the version.
   *  `lessons.title` is the derived copy a list can show without opening a version, and it
   *  is written only when a version is published. A version without its title could not
   *  answer "what did the visitor see on Tuesday". */
  title: z.string().min(1).max(120),
  summary: z.string().min(1).max(300),
  read: z.object({
    blocks: z.array(Block).min(1),
    nowAction: SHIPPED_BLOCKS.now,
  }),
  do: z.object({
    steps: z.array(Step).min(1).max(4),
  }),
  /** A lesson teaches; a challenge is the chapter's task. Same storage, same proof, same
   *  review queue - one path, not two. */
  kind: z.enum(['lesson', 'challenge']).default('lesson'),
  prove: Proof,
  check: z.object({
    criteria: z.tuple([Criterion, Criterion, Criterion]),
  }),
  extras: z
    .object({
      faq: z
        .array(z.object({ question: z.string().min(1).max(200), answer: z.string().min(1).max(1000) }))
        .max(6),
      resources: z.array(z.object({ title: z.string().min(1).max(120), href: z.string().max(500) })).max(5),
    })
    .partial()
    .optional(),
});

export type Lesson = z.infer<typeof Lesson>;
export type Step = z.infer<typeof Step>;
export type Proof = z.infer<typeof Proof>;
