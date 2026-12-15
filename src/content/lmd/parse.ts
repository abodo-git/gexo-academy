/**
 * The LMD parser: Markdown with directives in, a line-numbered document out.
 *
 * It does not decide whether a lesson is good; it decides what the file says, and
 * records where each piece came from so a report line can name the line. Every
 * defect it cannot resolve becomes an issue rather than an exception: one bad file
 * must never stop a batch.
 */
import { parse as parseYaml } from 'yaml';

export type Severity = 'error' | 'warning';

export interface Issue {
  readonly severity: Severity;
  readonly code: string;
  readonly line: number;
  readonly message: string;
}

export const SECTIONS = ['اقرأ', 'نفّذ', 'أثبت', 'تحقّق'] as const;
export type SectionName = (typeof SECTIONS)[number];

export interface Directive {
  readonly name: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly body: string;
  readonly line: number;
  /** Last line the directive owns, closing fence included. */
  readonly endLine: number;
  readonly inner: readonly Directive[];
}

export interface ParsedSection {
  readonly name: SectionName;
  readonly line: number;
  /** Lines of the section body, with the file line number for each. */
  readonly lines: readonly { readonly text: string; readonly line: number }[];
}

export interface ParsedLesson {
  readonly frontmatter: unknown;
  readonly frontmatterLine: number;
  readonly hasFrontmatter: boolean;
  readonly frontmatterClosed: boolean;
  readonly sections: readonly ParsedSection[];
  readonly directives: readonly Directive[];
  readonly issues: readonly Issue[];
  readonly source: string;
}

const FRONTMATTER_OPEN = /^---\s*$/;
const SECTION_HEADING = /^##\s+(.+?)\s*$/;
const DIRECTIVE_OPEN = /^(:{3,})\s*([A-Za-z][\w-]*)\s*(?:\{(.*)\})?\s*$/;
const DIRECTIVE_CLOSE = /^(:{3,})\s*$/;
const HEADING_BOUNDARY = /^#{2,3}\s/;
const ATTR = /([A-Za-z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))/g;

function parseAttrs(raw: string | undefined): Record<string, string> {
  const attrs: Record<string, string> = {};
  if (!raw) return attrs;
  for (const match of raw.matchAll(ATTR)) {
    const key = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (key) attrs[key] = value;
  }
  return attrs;
}

/** Directives, nested one level: ::: for the outer, :::: for the inner. An
 *  unclosed directive is an issue at its own line, not a silent swallow. */
function parseDirectives(lines: readonly { text: string; line: number }[], issues: Issue[]): Directive[] {
  const out: Directive[] = [];
  let index = 0;

  while (index < lines.length) {
    const current = lines[index];
    if (!current) break;
    const open = DIRECTIVE_OPEN.exec(current.text);
    if (!open) {
      index += 1;
      continue;
    }

    const fence = open[1] ?? ':::';
    const name = open[2] ?? '';
    const startLine = current.line;
    const body: string[] = [];
    let inner: Directive[] = [];
    let closed = false;
    let implicitClose = false;
    let cursor = index + 1;

    while (cursor < lines.length) {
      const candidate = lines[cursor];
      if (!candidate) break;
      const close = DIRECTIVE_CLOSE.exec(candidate.text);
      if (close && (close[1] ?? '').length === fence.length) {
        closed = true;
        break;
      }
      // A directive also ends at the next section or step heading. That is the
      // shape LMD is actually written in: :::proof runs until ## تحقّق starts, and
      // that heading belongs to the next section, not to the directive.
      if (HEADING_BOUNDARY.test(candidate.text)) {
        closed = true;
        implicitClose = true;
        break;
      }
      const nested = DIRECTIVE_OPEN.exec(candidate.text);
      if (nested && (nested[1] ?? '').length > fence.length) {
        const innerFence = nested[1] ?? '';
        const innerStart = cursor;
        let innerEnd = cursor + 1;
        while (innerEnd < lines.length) {
          const candidateInner = lines[innerEnd];
          if (!candidateInner) break;
          const innerClose = DIRECTIVE_CLOSE.exec(candidateInner.text);
          if (innerClose && (innerClose[1] ?? '').length === innerFence.length) break;
          innerEnd += 1;
        }
        const innerLines = lines.slice(innerStart, innerEnd);
        inner = [...inner, ...parseDirectives(innerLines, issues)];
        cursor = innerEnd + 1;
        continue;
      }
      // A directive of the same fence opened inside the body means the outer one was never
      // closed: the author wrote `:::image{...}` and then `:::now` without a `:::` between them.
      // Without this check the second directive becomes body text, the block it named disappears,
      // and the lesson fails with no reason at all - which is how a fixture lesson lost its image
      // and its :::now block with an empty list of issues.
      const sibling = DIRECTIVE_OPEN.exec(candidate.text);
      if (sibling && (sibling[1] ?? '').length === fence.length) {
        issues.push({
          severity: 'error',
          code: 'directive-unclosed',
          line: startLine,
          message: `the directive :::${name} is not closed: :::${sibling[2] ?? ''} on line ${candidate.line} was read as its body`,
        });
        closed = true;
        implicitClose = true;
        break;
      }
      body.push(candidate.text);
      cursor += 1;
    }

    const lastBodyLine = lines[cursor - 1]?.line ?? startLine;
    const endLine = implicitClose
      ? lastBodyLine
      : closed
        ? (lines[cursor]?.line ?? lastBodyLine)
        : lastBodyLine;
    out.push({
      name,
      attrs: parseAttrs(open[3]),
      body: body.join('\n').trim(),
      line: startLine,
      endLine,
      inner,
    });
    index = implicitClose ? cursor : closed ? cursor + 1 : cursor;
  }

  return out;
}

export function parseLmd(source: string): ParsedLesson {
  const issues: Issue[] = [];
  // A browser textarea submits CRLF, and a file written on Windows arrives with CRLF. The
  // parser used to split on \n only, so every line kept a trailing \r and YAML read
  // `sample: true` as the string "true": an editor could not save a single lesson, and the
  // error it got named a field rather than the line ending. Normalise once, here, so every
  // entry point - the CLI importer, the editor, a test - sees the same text.
  const lines = source.replace(/\r\n?/g, '\n').split('\n');

  // Frontmatter
  let frontmatter: unknown = null;
  let hasFrontmatter = false;
  let frontmatterClosed = false;
  const frontmatterLine = 1;
  let bodyStart = 0;

  if (lines[0] !== undefined && FRONTMATTER_OPEN.test(lines[0])) {
    hasFrontmatter = true;
    let end = -1;
    for (let index = 1; index < lines.length; index += 1) {
      const candidate = lines[index];
      if (candidate !== undefined && FRONTMATTER_OPEN.test(candidate)) {
        end = index;
        break;
      }
    }
    if (end === -1) {
      issues.push({
        severity: 'error',
        code: 'frontmatter-unclosed',
        line: 1,
        message: 'the frontmatter opens with --- and never closes',
      });
      bodyStart = 1;
    } else {
      frontmatterClosed = true;
      const raw = lines.slice(1, end).join('\n');
      try {
        frontmatter = parseYaml(raw);
      } catch (error) {
        issues.push({
          severity: 'error',
          code: 'frontmatter-invalid',
          line: 1,
          message: `the frontmatter is not valid YAML: ${error instanceof Error ? error.message : 'unknown'}`,
        });
      }
      bodyStart = end + 1;
    }
  } else {
    issues.push({
      severity: 'error',
      code: 'frontmatter-missing',
      line: 1,
      message: 'the file must start with a --- frontmatter block',
    });
  }

  // Sections, in file order, with their line numbers
  const numbered = lines.map((text, index) => ({ text, line: index + 1 }));
  const body = numbered.slice(bodyStart);
  const sections: ParsedSection[] = [];

  let current: { name: SectionName; line: number; lines: { text: string; line: number }[] } | null = null;
  for (const entry of body) {
    const heading = SECTION_HEADING.exec(entry.text);
    if (heading) {
      const rawName = (heading[1] ?? '').trim();
      const match = SECTIONS.find((name) => rawName === name);
      if (match) {
        if (current) sections.push(current);
        current = { name: match, line: entry.line, lines: [] };
        continue;
      }
      issues.push({
        severity: 'error',
        code: 'section-unknown',
        line: entry.line,
        message: `section "${rawName}" is not one of ${SECTIONS.join(', ')}`,
      });
      if (current) sections.push(current);
      current = null;
      continue;
    }
    if (current) current.lines.push(entry);
  }
  if (current) sections.push(current);

  const seen = new Set<SectionName>();
  for (const section of sections) {
    if (seen.has(section.name)) {
      issues.push({
        severity: 'error',
        code: 'section-duplicate',
        line: section.line,
        message: `section "${section.name}" appears more than once; the second one is not merged`,
      });
    }
    seen.add(section.name);
  }
  for (const name of SECTIONS) {
    if (!seen.has(name)) {
      issues.push({
        severity: 'error',
        code: 'section-missing',
        line: 1,
        message: `the section "## ${name}" is missing`,
      });
    }
  }

  const order = sections.map((section) => SECTIONS.indexOf(section.name));
  for (let index = 1; index < order.length; index += 1) {
    const previous = order[index - 1];
    const now = order[index];
    if (previous !== undefined && now !== undefined && now < previous) {
      const section = sections[index];
      issues.push({
        severity: 'error',
        code: 'section-order',
        line: section?.line ?? 1,
        message: `the sections must be in the order ${SECTIONS.join(' → ')}`,
      });
    }
  }

  // Parsed per section: a directive ends at a closing fence, at a heading, or at
  // the end of its own section, and can never swallow the next section. That is
  // the shape the format is written in; :::proof runs until ## تحقّق starts.
  const directives = sections.flatMap((section) => parseDirectives(section.lines, issues));

  return {
    frontmatter,
    frontmatterLine,
    hasFrontmatter,
    frontmatterClosed,
    sections,
    directives,
    issues,
    source,
  };
}

export function sectionOf(lesson: ParsedLesson, name: SectionName): ParsedSection | undefined {
  return lesson.sections.find((section) => section.name === name);
}
