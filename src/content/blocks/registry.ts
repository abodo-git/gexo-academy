/**
 * The block registry: one place that says which blocks exist, which ship, and
 * which are refused on purpose. Nothing else decides whether a block name is
 * legal: the linter, the importer, the editor and the renderer all ask this file.
 */
import { z } from 'zod';
import { EMBED_REFUSAL_HINT } from '@/config/embeds';
import {
  Callout,
  Checklist,
  Code,
  EmbedSim,
  Flashcards,
  Heading,
  Image,
  List,
  Match,
  Now,
  Order,
  Paragraph,
  QuizInline,
  Reveal,
  Table,
  Video,
} from './schema';

export const SHIPPED_BLOCKS = {
  paragraph: Paragraph,
  heading: Heading,
  list: List,
  callout: Callout,
  image: Image,
  video: Video,
  code: Code,
  table: Table,
  now: Now,
  'quiz-inline': QuizInline,
  flashcards: Flashcards,
  match: Match,
  order: Order,
  reveal: Reveal,
  checklist: Checklist,
  'embed-sim': EmbedSim,
} as const;

export type BlockName = keyof typeof SHIPPED_BLOCKS;

export const BLOCK_NAMES = Object.keys(SHIPPED_BLOCKS) as BlockName[];

export const TEXTUAL_BLOCKS: readonly BlockName[] = [
  'paragraph',
  'heading',
  'list',
  'callout',
  'image',
  'video',
  'code',
  'table',
  'now',
];

export const INTERACTIVE_BLOCKS: readonly BlockName[] = [
  'quiz-inline',
  'flashcards',
  'match',
  'order',
  'reveal',
  'checklist',
  'embed-sim',
];

/**
 * Blocks ref 05 describes that the first version does not ship, each with its
 * reason. A lesson using one fails as an unknown block, which is the honest
 * outcome: half-supporting a block is worse than refusing it.
 */
export const OUT_OF_SCOPE: Readonly<Record<string, string>> = {
  hotspot:
    'an author cannot place coordinates without a preview, and a plausible lesson with the wrong hotspot is the worst thing this product could ship',
  compare: 'no sanitised pair of assets and no view yet',
  diagram: 'no sanitiser is specified for the diagram source',
  'code-playground': 'the only block that executes code; it needs its own isolation story',
};

export const Block = z.discriminatedUnion('type', [
  Paragraph,
  Heading,
  List,
  Callout,
  Image,
  Video,
  Code,
  Table,
  Now,
  QuizInline,
  Flashcards,
  Match,
  Order,
  Reveal,
  Checklist,
  EmbedSim,
]);

export type Block = z.infer<typeof Block>;

export function isBlockName(name: string): name is BlockName {
  return Object.hasOwn(SHIPPED_BLOCKS, name);
}

/** Why a name is refused, for a report line that tells the author what to do. */
export function refusalReason(name: string): string {
  if (Object.hasOwn(OUT_OF_SCOPE, name)) {
    return 'block "' + name + '" is not in the first version: ' + OUT_OF_SCOPE[name];
  }
  return 'block "' + name + '" is not registered. Allowed: ' + BLOCK_NAMES.join(', ');
}

/** Why a host is refused, and the one route that can change it. */
export function embedRefusalReason(src: string): string {
  return 'embed-sim source "' + src + '" is not on the embed allowlist: ' + EMBED_REFUSAL_HINT;
}
