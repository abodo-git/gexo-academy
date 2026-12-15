/**
 * LMD text to a Lesson object.
 *
 * The linter answers "is this file legal"; this answers "what object does it
 * describe". They share the proof rule and the block converter, so the importer
 * cannot store something the linter would refuse for a different reason than the
 * one it reports.
 */
import type { Block } from '@/content/blocks/registry';
import { Lesson, LmdFrontmatter, type Proof } from '@/content/lesson/schema';
import { toBlocks } from './blocks';
import { type Issue, type ParsedLesson, parseLmd, sectionOf } from './parse';
import { buildProof } from './proof';

export interface BuiltLesson {
  readonly frontmatter: LmdFrontmatter | null;
  readonly lesson: Lesson | null;
  readonly issues: readonly Issue[];
}

export function buildLesson(source: string): BuiltLesson {
  const parsed = parseLmd(source);
  const issues: Issue[] = [...parsed.issues];

  const frontmatter = buildFrontmatter(parsed, issues);
  const read = sectionOf(parsed, 'اقرأ');
  const readConverted = toBlocks(read?.lines ?? [], parsed.directives, { skip: ['proof'] });
  issues.push(...readConverted.issues);
  const nowAction = readConverted.blocks.find((block) => block.type === 'now') ?? null;
  const blocks = readConverted.blocks.filter((block) => block.type !== 'now');

  const steps = buildSteps(parsed, issues);
  const proof = buildProofSection(parsed, issues);
  const criteria = buildCriteria(parsed, issues);

  if (
    !frontmatter ||
    !nowAction ||
    blocks.length === 0 ||
    steps.length === 0 ||
    !proof ||
    criteria.length !== 3
  ) {
    // A guard that answers null with an empty list of reasons is a dead end: the importer and the
    // fixture script can only say "does not build ()". So when nothing else was recorded, the
    // missing pieces are named here.
    if (issues.length === 0) {
      const missing = [
        frontmatter ? null : 'the frontmatter',
        nowAction ? null : 'the :::now block',
        blocks.length === 0 ? 'the read blocks' : null,
        steps.length === 0 ? 'the steps under ## نفّذ' : null,
        proof ? null : 'the :::proof block',
        criteria.length === 3 ? null : 'three criteria under ## تحقّق',
      ].filter((entry): entry is string => entry !== null);
      issues.push({
        severity: 'error',
        code: 'lesson-incomplete',
        line: 1,
        message: `the lesson is missing ${missing.join(', ')}`,
      });
    }
    return { frontmatter, lesson: null, issues };
  }

  const candidate = {
    schemaVersion: 1 as const,
    title: frontmatter.title,
    kind: frontmatter.kind === 'challenge' ? ('challenge' as const) : ('lesson' as const),
    summary: frontmatter.summary,
    read: { blocks, nowAction },
    do: { steps },
    prove: proof,
    check: { criteria: [criteria[0] as string, criteria[1] as string, criteria[2] as string] },
  };

  const result = Lesson.safeParse(candidate);
  if (!result.success) {
    for (const problem of result.error.issues) {
      issues.push({
        severity: 'error',
        code: `lesson-${problem.path.join('.') || 'shape'}`,
        line: 1,
        message: problem.message,
      });
    }
    return { frontmatter, lesson: null, issues };
  }

  return { frontmatter, lesson: result.data, issues };
}

function buildFrontmatter(parsed: ParsedLesson, issues: Issue[]): LmdFrontmatter | null {
  const result = LmdFrontmatter.safeParse(parsed.frontmatter);
  if (result.success) return result.data;
  for (const problem of result.error.issues) {
    issues.push({
      severity: 'error',
      code: `frontmatter-${problem.path.join('.') || 'shape'}`,
      line: parsed.frontmatterLine,
      message: problem.message,
    });
  }
  return null;
}

/** A step is a `### title` and the lines under it, up to the next heading. */
function buildSteps(parsed: ParsedLesson, issues: Issue[]): { title: string; blocks: Block[] }[] {
  const section = sectionOf(parsed, 'نفّذ');
  if (!section) return [];

  const groups: { title: string; lines: { text: string; line: number }[] }[] = [];
  for (const entry of section.lines) {
    const heading = /^###\s+(.+?)\s*$/.exec(entry.text.trim());
    if (heading) {
      groups.push({ title: heading[1] ?? '', lines: [] });
      continue;
    }
    groups.at(-1)?.lines.push(entry);
  }

  return groups
    .map((group) => {
      const converted = toBlocks(group.lines, parsed.directives, { skip: ['proof'] });
      issues.push(...converted.issues);
      return { title: group.title, blocks: [...converted.blocks] };
    })
    .filter((step) => step.blocks.length > 0);
}

function buildProofSection(parsed: ParsedLesson, issues: Issue[]): Proof | null {
  const section = sectionOf(parsed, 'أثبت');
  if (!section) return null;
  const directive = parsed.directives.find(
    (entry) => entry.name === 'proof' && section.lines.some((line) => line.line === entry.line),
  );
  if (!directive) return null;
  const built = buildProof(directive);
  issues.push(...built.issues);
  return built.proof;
}

function buildCriteria(parsed: ParsedLesson, issues: Issue[]): string[] {
  const section = sectionOf(parsed, 'تحقّق');
  if (!section) return [];
  const criteria: string[] = [];
  for (const entry of section.lines) {
    const match = /^[-*]\s+(أنجزتها إذا.*)$/.exec(entry.text.trim());
    if (match?.[1]) criteria.push(match[1]);
  }
  if (criteria.length !== 3) {
    issues.push({
      severity: 'error',
      code: 'criteria-count',
      line: section.line,
      message: `${criteria.length} criteria; exactly three`,
    });
  }
  return criteria;
}
