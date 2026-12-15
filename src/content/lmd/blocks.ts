/**
 * Markdown lines to blocks, with the line number kept for every problem.
 *
 * This is the conversion rule ref 05 only implies: three of the twenty blocks are
 * written as plain markdown and converted here (list, image, code, table), a
 * directive becomes the block whose name the registry knows, and anything that is
 * neither becomes an issue instead of being passed through. Nothing here decides
 * whether a block is good; it decides what the block is.
 */
import type { Block } from '@/content/blocks/registry';
import { isBlockName, refusalReason } from '@/content/blocks/registry';
import type { Directive, Issue } from './parse';

export interface Converted {
  readonly blocks: readonly Block[];
  readonly issues: readonly Issue[];
  /** Word count of the prose that is meant to be read, for the read budget. */
  readonly words: number;
}

interface Line {
  readonly text: string;
  readonly line: number;
}

const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)\s*$/;
const BULLET = /^[-*]\s+(.*)$/;
const CHECKBOX = /^[-*]\s+\[[ xX]\]\s*(.*)$/;
const ORDERED = /^\d+[.)]\s+(.*)$/;
const FENCE = /^```(\w*)\s*$/;
const TABLE_ROW = /^\|(.+)\|\s*$/;
const HTML_IMG = /<img\b/i;

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function attrsToBlock(
  name: string,
  attrs: Readonly<Record<string, string>>,
  body: string,
  line: number,
  issues: Issue[],
  /** The directives nested inside this one, already parsed: a `::::callout` inside a `:::reveal`. */
  inner: readonly Directive[] = [],
): Block | null {
  const lines = body
    .split('\n')
    .map((text) => text.trim())
    .filter(Boolean);

  switch (name) {
    case 'now':
      return { type: 'now', action: body.trim() };
    case 'callout':
      return {
        type: 'callout',
        tone: (attrs.tone as 'tip' | 'warning' | 'note') ?? 'note',
        text: body.trim(),
      };
    case 'image':
      return {
        type: 'image',
        assetId: attrs.assetId ?? '',
        alt: attrs.alt ?? '',
        ...(attrs.caption ? { caption: attrs.caption } : {}),
      };
    case 'video':
      return {
        type: 'video',
        provider: (attrs.provider as 'youtube' | 'hosted') ?? 'youtube',
        id: attrs.id ?? '',
        ...(attrs.captionsUrl ? { captionsUrl: attrs.captionsUrl } : {}),
      };
    case 'code':
      return {
        type: 'code',
        lang: attrs.lang ?? 'text',
        code: body,
        ...(attrs.filename ? { filename: attrs.filename } : {}),
      };
    case 'quiz-inline': {
      const options = lines
        .filter((text) => /^[-*]\s+\[[ xX]\]/.test(text))
        .map((text) => text.replace(/^[-*]\s+\[[ xX]\]\s*/, ''));
      const answers = lines
        .filter((text) => /^[-*]\s+\[[xX]\]/.test(text))
        .map((text) => options.indexOf(text.replace(/^[-*]\s+\[[ xX]\]\s*/, '')))
        .filter((index) => index >= 0);
      const question = lines.find((text) => !/^[-*]\s+\[[ xX]\]/.test(text) && !text.startsWith('>')) ?? '';
      const explanation = lines.find((text) => text.startsWith('>'))?.replace(/^>\s*/, '');
      return {
        type: 'quiz-inline',
        question,
        options,
        answers,
        ...(explanation ? { explanation } : {}),
      };
    }
    case 'checklist':
      return {
        type: 'checklist',
        items: lines.map((text) => text.replace(/^[-*]\s+(\[[ xX]\]\s*)?/, '')),
      };
    case 'flashcards': {
      const cards = lines
        .filter((text) => text.includes('::'))
        .map((text) => {
          const [front = '', back = ''] = text.replace(/^[-*]\s+/, '').split('::');
          return { front: front.trim(), back: back.trim() };
        });
      return { type: 'flashcards', cards };
    }
    case 'match': {
      const pairs = lines
        .filter((text) => text.includes('='))
        .map((text) => {
          const [left = '', right = ''] = text.replace(/^[-*]\s+/, '').split('=');
          return { left: left.trim(), right: right.trim() };
        });
      return { type: 'match', pairs };
    }
    case 'order': {
      const items = lines.map((text) => text.replace(/^[-*]\s+/, ''));
      return { type: 'order', items, correctOrder: items.map((_, index) => index) };
    }
    case 'hotspot': {
      // One spot per body line: `- x=12 y=40 | العنوان | الشرح`. The coordinates are numbers in the
      // text because an author types them that way, and they are checked in the schema, not here.
      const spots = lines
        .map((text) =>
          /^[-*]\s*x=(\d+(?:\.\d+)?)\s+y=(\d+(?:\.\d+)?)\s*\|\s*([^|]+?)\s*\|\s*(.+)$/.exec(text),
        )
        .filter((match): match is RegExpExecArray => match !== null)
        .map((match) => ({
          x: Number(match[1]),
          y: Number(match[2]),
          title: (match[3] ?? '').trim(),
          body: (match[4] ?? '').trim(),
        }));
      return { type: 'hotspot', assetId: attrs.assetId ?? '', spots };
    }
    case 'compare':
      return {
        type: 'compare',
        beforeAssetId: attrs.beforeAssetId ?? '',
        afterAssetId: attrs.afterAssetId ?? '',
        beforeLabel: attrs.beforeLabel ?? '',
        afterLabel: attrs.afterLabel ?? '',
        ...(attrs.caption ? { caption: attrs.caption } : {}),
      };
    case 'reveal': {
      // A reveal hides blocks, so it has to hold some. They are converted by this same function, not by
      // a second converter: a nested directive is a block like any other, and two converters would drift.
      type Nestable = Extract<
        Block,
        { type: 'paragraph' | 'heading' | 'list' | 'callout' | 'image' | 'code' }
      >;
      // The schema for a reveal holds only the blocks that read as prose - the same list the registry
      // calls NESTABLE - so a quiz or a hotspot inside one is refused by name rather than dropped.
      const nestable = new Set(['paragraph', 'heading', 'list', 'callout', 'image', 'code']);
      const nested: Nestable[] = [];
      for (const entry of inner) {
        const block = attrsToBlock(entry.name, entry.attrs, entry.body, entry.line, issues, entry.inner);
        if (!block) continue;
        if (!nestable.has(block.type)) {
          issues.push({
            severity: 'error',
            code: 'reveal-not-nestable',
            line: entry.line,
            message: `"${block.type}" cannot live inside a reveal: paragraph, heading, list, callout, image or code`,
          });
          continue;
        }
        nested.push(block as Nestable);
      }
      return { type: 'reveal', label: attrs.label ?? '', blocks: nested };
    }
    case 'embed-sim':
      return {
        type: 'embed-sim',
        src: attrs.src ?? '',
        ...(attrs.height ? { height: Number(attrs.height) } : {}),
      };
    default:
      issues.push({ severity: 'error', code: 'block-unknown', line, message: refusalReason(name) });
      return null;
  }
}

export function toBlocks(
  input: readonly Line[],
  directives: readonly Directive[],
  options: { readonly skip?: readonly string[] } = {},
): Converted {
  const skip = new Set(options.skip ?? ['proof']);
  const issues: Issue[] = [];
  const blocks: Block[] = [];
  let words = 0;

  const directiveAt = new Map<number, Directive>();
  for (const directive of directives) directiveAt.set(directive.line, directive);

  let index = 0;
  while (index < input.length) {
    const current = input[index];
    if (!current) break;
    const text = current.text.trim();

    if (!text) {
      index += 1;
      continue;
    }

    const directive = directiveAt.get(current.line);
    if (directive && skip.has(directive.name)) {
      index += 1;
      while (index < input.length && (input[index]?.line ?? 0) <= directive.endLine) index += 1;
      continue;
    }
    if (directive) {
      const block = attrsToBlock(
        directive.name,
        directive.attrs,
        directive.body,
        directive.line,
        issues,
        directive.inner,
      );
      if (block) {
        blocks.push(block);
        words += countWords(directive.body);
      }
      // Skip everything the directive owns, closing fence included.
      index += 1;
      while (index < input.length && (input[index]?.line ?? 0) <= directive.endLine) index += 1;
      continue;
    }

    if (HTML_IMG.test(text)) {
      issues.push({
        severity: 'error',
        code: 'raw-html',
        line: current.line,
        message: 'raw HTML is not a block; use :::image with alt text, or ![alt](src)',
      });
      index += 1;
      continue;
    }

    const fence = FENCE.exec(text);
    if (fence) {
      const lang = fence[1] || 'text';
      const body: string[] = [];
      let cursor = index + 1;
      while (cursor < input.length) {
        const candidate = input[cursor];
        if (!candidate) break;
        if (/^```\s*$/.test(candidate.text.trim())) break;
        body.push(candidate.text);
        cursor += 1;
      }
      blocks.push({ type: 'code', lang, code: body.join('\n') });
      index = cursor + 1;
      continue;
    }

    const image = IMAGE.exec(text);
    if (image) {
      blocks.push({
        type: 'image',
        assetId: 'inline-image',
        alt: image[1] ?? '',
        ...(image[3] ? { caption: image[3] } : {}),
      });
      if (!image[1]) {
        issues.push({
          severity: 'error',
          code: 'image-no-alt',
          line: current.line,
          message: 'every image needs alt text: ![وصف الصورة](المصدر)',
        });
      }
      index += 1;
      continue;
    }

    if (TABLE_ROW.test(text)) {
      const rows: string[][] = [];
      let cursor = index;
      while (cursor < input.length) {
        const candidate = input[cursor];
        if (!candidate) break;
        const row = TABLE_ROW.exec(candidate.text.trim());
        if (!row) break;
        const cells = (row[1] ?? '')
          .split('|')
          .map((cell) => cell.trim())
          .filter((cell) => !/^:?-{2,}:?$/.test(cell));
        if (cells.length > 0) rows.push(cells);
        cursor += 1;
      }
      const [headers = [], ...rest] = rows;
      if (headers.length > 0) blocks.push({ type: 'table', headers, rows: rest });
      index = cursor;
      continue;
    }

    if (CHECKBOX.test(text)) {
      issues.push({
        severity: 'error',
        code: 'checkbox-outside-scope',
        line: current.line,
        message:
          'a checkbox belongs in :::checklist, :::quiz-inline options, or the criteria of :::proof; anywhere else it is an error',
      });
      index += 1;
      continue;
    }

    if (BULLET.test(text) || ORDERED.test(text)) {
      const ordered = ORDERED.test(text);
      const items: string[] = [];
      let cursor = index;
      while (cursor < input.length) {
        const candidate = input[cursor];
        if (!candidate) break;
        const lineText = candidate.text.trim();
        const item = ordered ? ORDERED.exec(lineText) : BULLET.exec(lineText);
        if (!item) break;
        items.push(item[1] ?? '');
        cursor += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      words += items.reduce((total, item) => total + countWords(item), 0);
      index = cursor;
      continue;
    }

    // A paragraph runs to the next blank line, directive or structural line.
    const paragraph: string[] = [];
    let cursor = index;
    while (cursor < input.length) {
      const candidate = input[cursor];
      if (!candidate) break;
      const lineText = candidate.text.trim();
      if (
        !lineText ||
        directiveAt.has(candidate.line) ||
        BULLET.test(lineText) ||
        ORDERED.test(lineText) ||
        CHECKBOX.test(lineText) ||
        FENCE.test(lineText) ||
        IMAGE.test(lineText) ||
        TABLE_ROW.test(lineText) ||
        HTML_IMG.test(lineText)
      ) {
        break;
      }
      paragraph.push(lineText);
      cursor += 1;
    }
    if (paragraph.length > 0) {
      const joined = paragraph.join(' ');
      blocks.push({ type: 'paragraph', text: joined });
      words += countWords(joined);
    } else {
      cursor = index + 1;
    }
    index = cursor;
  }

  return { blocks, issues, words };
}

export function countWordsOf(text: string): number {
  return countWords(text);
}

export { isBlockName };
