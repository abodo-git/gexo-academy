/**
 * The content blocks: data with a Zod schema, never HTML and never executable
 * MDX. The content editor is a possible attack surface, and the block registry is
 * what closes it.
 *
 * Sixteen blocks ship in the first version, nine textual and seven interactive.
 * Four from ref 05 do not ship; they are named in OUT_OF_SCOPE with the reason, so
 * a lesson that uses them fails as an unknown block instead of half-working.
 */
import { z } from 'zod';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'lowercase words separated by hyphens');

export const Paragraph = z.object({
  type: z.literal('paragraph'),
  text: z.string().min(1).max(4000),
});

export const Heading = z.object({
  type: z.literal('heading'),
  level: z.union([z.literal(2), z.literal(3)]),
  text: z.string().min(1).max(120),
});

export const List = z.object({
  type: z.literal('list'),
  ordered: z.boolean(),
  items: z.array(z.string().min(1).max(400)).min(1).max(12),
});

export const Callout = z.object({
  type: z.literal('callout'),
  tone: z.enum(['tip', 'warning', 'note']),
  text: z.string().min(1).max(800),
});

export const Image = z.object({
  type: z.literal('image'),
  assetId: slug,
  /** Alt text is mandatory: an image without it is a defect, not a block. */
  alt: z.string().min(1).max(240),
  caption: z.string().max(240).optional(),
});

export const Video = z.object({
  type: z.literal('video'),
  provider: z.enum(['youtube', 'hosted']),
  id: z.string().min(1).max(120),
  /** The linter requires this or a transcript block directly after. */
  captionsUrl: z.string().max(500).optional(),
});

export const Code = z.object({
  type: z.literal('code'),
  lang: z.string().min(1).max(30),
  code: z.string().min(1).max(6000),
  filename: z.string().max(120).optional(),
});

export const Table = z.object({
  type: z.literal('table'),
  headers: z.array(z.string().min(1).max(80)).min(1).max(6),
  rows: z
    .array(z.array(z.string().max(400)))
    .min(1)
    .max(30),
});

/** The mandatory "do this now" block: one action, one sentence. */
export const Now = z.object({
  type: z.literal('now'),
  action: z.string().min(1).max(200),
});

export const QuizInline = z.object({
  type: z.literal('quiz-inline'),
  question: z.string().min(1).max(400),
  options: z.array(z.string().min(1).max(200)).min(2).max(6),
  /** Correct options by index. Multi-answer is a schema change, not new syntax. */
  answers: z.array(z.number().int().min(0)).min(1),
  explanation: z.string().max(600).optional(),
});

export const Flashcards = z.object({
  type: z.literal('flashcards'),
  cards: z
    .array(z.object({ front: z.string().min(1).max(200), back: z.string().min(1).max(400) }))
    .min(1)
    .max(20),
});

export const Match = z.object({
  type: z.literal('match'),
  pairs: z
    .array(z.object({ left: z.string().min(1).max(120), right: z.string().min(1).max(120) }))
    .min(2)
    .max(8),
});

export const Order = z.object({
  type: z.literal('order'),
  items: z.array(z.string().min(1).max(160)).min(2).max(8),
  correctOrder: z.array(z.number().int().min(0)).min(2).max(8),
});

export const Checklist = z.object({
  type: z.literal('checklist'),
  items: z.array(z.string().min(1).max(140)).min(1).max(6),
});

export const EmbedSim = z.object({
  type: z.literal('embed-sim'),
  /** The linter checks the host against the allowlist; a schema cannot. */
  src: z.string().min(1).max(500),
  height: z.number().int().min(120).max(1200).optional(),
});

/** Textual blocks that may be nested one level inside `reveal`. */
export const NESTABLE = [Paragraph, Heading, List, Callout, Image, Code] as const;

export const HotspotSpot = z.object({
  /** Percentages of the image's own box, so a point lands where the author put it at any width. */
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(300),
});

export const Hotspot = z.object({
  type: z.literal('hotspot'),
  assetId: slug,
  spots: z.array(HotspotSpot).min(1).max(8),
});

export const Compare = z.object({
  type: z.literal('compare'),
  /** Two stored images: the one before the change, and the one after it. */
  beforeAssetId: slug,
  afterAssetId: slug,
  /** What each side is. Without them a slider shows two pictures and says nothing. */
  beforeLabel: z.string().min(1).max(60),
  afterLabel: z.string().min(1).max(60),
  caption: z.string().max(240).optional(),
});

export const Reveal = z.object({
  type: z.literal('reveal'),
  label: z.string().min(1).max(80),
  blocks: z.array(z.discriminatedUnion('type', NESTABLE)).min(1).max(6),
});
