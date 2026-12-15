/**
 * lintLesson: one pure function over a parsed LMD file, built on the Zod schema
 * rather than beside it.
 *
 * Rules that come from the corpus rather than from the document:
 * - nothing returns early. A file missing a section still reports everything else
 *   wrong with it, because the author gets one round trip, not five.
 * - every check must be able to fail, and each one has a case that proves it does.
 * - an unknown block is refused by the registry, not by a regex.
 * - a bad file never stops a batch; lintFiles reports one line per file.
 */

import { isTrustedEmbedHost } from '@/config/embeds';
import { LmdFrontmatter } from '@/content/lesson/schema';
import { countWordsOf, toBlocks } from './blocks';
import type { Issue } from './parse';
import { parseLmd, sectionOf } from './parse';
import { buildProof } from './proof';

export interface LintOptions {
  /** Hosts an embed-sim block may load. Defaults to the shipped allowlist. */
  readonly embedHosts?: readonly string[];
  /** Words that only warn, and words that fail, for the read section. */
  readonly readWarnWords?: number;
  readonly readMaxWords?: number;
  /** Where the mandatory now-block must appear, in words from the section start. */
  readonly nowWithinWords?: number;
  /** Praise and hype vocabulary, matched on word boundaries. */
  readonly hype?: readonly string[];
  readonly imperativeVerbs?: readonly string[];
}

// Ref 05 names three examples and calls the list configurable; the old script's
// list adds four more, one of which was broken (a trailing space inside the word).
// Nothing here comes from a test case.
const DEFAULT_HYPE = ['مذهل', 'خارق', 'سر', 'حصريًا', 'حصريا', 'لا يصدق', 'ثورة'];
const DEFAULT_VERBS = [
  'افتح',
  'أنشئ',
  'انقل',
  'اكتب',
  'احذف',
  'أضف',
  'صوّر',
  'اضغط',
  'اختر',
  'اقرأ',
  'أرسل',
  'شارك',
  'فعّل',
  'رتّب',
  'احفظ',
  'حدّد',
  'راجع',
  'افحص',
  'اربط',
  'سمّ',
  'قس',
  'شغّل',
  'انسخ',
  'الصق',
  'ثبّت',
  'افعل',
  'نفّذ',
  'ضع',
  'كرّر',
  'جرّب',
  'استخدم',
  'حوّل',
  'احسب',
  'قارن',
  'أعد',
  'غيّر',
  'امسح',
  'سجّل',
];

const CRITERION_PREFIX = 'أنجزتها إذا';
const UTM = /[?&](utm_[a-z]+|fbclid|gclid)=/i;

function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function words(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean);
}

/** Word-boundary match that works for Arabic: the boundary is any character that
 *  is not a letter or digit, including Arabic punctuation and line ends. */
function hasWord(text: string, needle: string): boolean {
  const haystack = normalizeArabic(text);
  const target = normalizeArabic(needle);
  let from = 0;
  while (true) {
    const at = haystack.indexOf(target, from);
    if (at === -1) return false;
    const before = at === 0 ? '' : (haystack[at - 1] ?? '');
    const after = haystack[at + target.length] ?? '';
    const boundary = (char: string): boolean => char === '' || !/[\p{L}\p{N}]/u.test(char);
    // Arabic glues its definite article on: «السر» is still the word «سر».
    const withArticle =
      at >= 2 && haystack.slice(at - 2, at) === 'ال' && boundary(at >= 3 ? (haystack[at - 3] ?? '') : '');
    if ((boundary(before) && boundary(after)) || (withArticle && boundary(after))) return true;
    from = at + 1;
  }
}

export function lintLesson(source: string, options: LintOptions = {}): Issue[] {
  const parsed = parseLmd(source);
  const issues: Issue[] = [...parsed.issues];

  // --- frontmatter ---------------------------------------------------------
  if (parsed.hasFrontmatter && parsed.frontmatterClosed) {
    const result = LmdFrontmatter.safeParse(parsed.frontmatter);
    if (!result.success) {
      for (const problem of result.error.issues) {
        issues.push({
          severity: 'error',
          code: `frontmatter-${problem.path.join('.')}`,
          line: parsed.frontmatterLine,
          message: `${problem.path.join('.')}: ${problem.message}`,
        });
      }
    }
  }

  // --- read ----------------------------------------------------------------
  const readSection = sectionOf(parsed, 'اقرأ');
  const readDirectives = parsed.directives.filter((directive) =>
    readSection?.lines.some((entry) => entry.line === directive.line),
  );
  const read = readSection
    ? toBlocks(readSection.lines, readDirectives)
    : { blocks: [], issues: [], words: 0 };
  issues.push(...read.issues);

  const nowBlocks = read.blocks.filter((block) => block.type === 'now');
  if (readSection) {
    if (nowBlocks.length === 0) {
      issues.push({
        severity: 'error',
        code: 'now-missing',
        line: readSection.line,
        message: 'the read section needs one :::now block: the first action, before the first minute ends',
      });
    }
    if (nowBlocks.length > 1) {
      issues.push({
        severity: 'error',
        code: 'now-duplicate',
        line: readSection.line,
        message: `one :::now block, not ${nowBlocks.length}`,
      });
    }
    for (const now of nowBlocks) {
      if (now.type === 'now' && now.action.trim().length === 0) {
        issues.push({
          severity: 'error',
          code: 'now-empty',
          line: readSection.line,
          message: 'the :::now block needs one action, not an empty block',
        });
      }
    }
    const contentBlocks = read.blocks.filter((block) => block.type !== 'now');
    if (contentBlocks.length === 0) {
      issues.push({
        severity: 'error',
        code: 'read-empty',
        line: readSection.line,
        message: 'the read section needs content besides :::now',
      });
    }
    const limit = options.nowWithinWords ?? 200;
    let seen = 0;
    let nowAt = -1;
    for (const [index, block] of read.blocks.entries()) {
      if (block.type === 'now' && nowAt === -1) nowAt = seen;
      if (block.type === 'paragraph') seen += countWordsOf(block.text);
      if (block.type === 'list') seen += block.items.reduce((total, item) => total + countWordsOf(item), 0);
      if (block.type === 'now') seen += countWordsOf(block.action);
      if (nowAt !== -1 && index >= 0 && seen > limit) break;
    }
    if (nowAt > limit) {
      issues.push({
        severity: 'warning',
        code: 'now-late',
        line: readSection.line,
        message: `the now block appears after about ${limit} words; it belongs in the first minute`,
      });
    }
    const warnAt = options.readWarnWords ?? 1200;
    const maxAt = options.readMaxWords ?? 1500;
    if (read.words > maxAt) {
      issues.push({
        severity: 'error',
        code: 'read-too-long',
        line: readSection.line,
        message: `the read section is ${read.words} words; eight minutes is about ${maxAt}`,
      });
    } else if (read.words > warnAt) {
      issues.push({
        severity: 'warning',
        code: 'read-long',
        line: readSection.line,
        message: `the read section is ${read.words} words; keep it under ${warnAt}`,
      });
    }
  }

  // --- do ------------------------------------------------------------------
  const doSection = sectionOf(parsed, 'نفّذ');
  const verbs = options.imperativeVerbs ?? DEFAULT_VERBS;
  if (doSection) {
    const stepLines = doSection.lines.filter((entry) => /^###\s/.test(entry.text));
    if (stepLines.length === 0) {
      issues.push({
        severity: 'error',
        code: 'step-missing',
        line: doSection.line,
        message: 'the do section needs at least one step heading: ### افتح ...',
      });
    }
    if (stepLines.length > 4) {
      issues.push({
        severity: 'error',
        code: 'step-count',
        line: doSection.line,
        message: `${stepLines.length} steps; four at most`,
      });
    }
    for (const step of stepLines) {
      const title = step.text.replace(/^###\s*/, '').trim();
      if (!title) {
        issues.push({
          severity: 'error',
          code: 'step-title-empty',
          line: step.line,
          message: 'the step heading has no title',
        });
        continue;
      }
      if (title.length > 80) {
        issues.push({
          severity: 'error',
          code: 'step-title-long',
          line: step.line,
          message: `the step title is ${title.length} characters; 80 at most`,
        });
      }
      const first = normalizeArabic(title).split(/\s+/)[0] ?? '';
      const imperative = verbs.some((verb) => normalizeArabic(verb) === first);
      if (!imperative) {
        issues.push({
          severity: 'warning',
          code: 'step-title-not-imperative',
          line: step.line,
          message: `the step title should start with a command verb: ${title}`,
        });
      }
    }
  }

  // --- prove ---------------------------------------------------------------
  const proveSection = sectionOf(parsed, 'أثبت');
  if (proveSection) {
    const proofDirectives = parsed.directives.filter(
      (directive) =>
        directive.name === 'proof' && proveSection.lines.some((entry) => entry.line === directive.line),
    );
    if (proofDirectives.length === 0) {
      issues.push({
        severity: 'error',
        code: 'proof-missing',
        line: proveSection.line,
        message: 'the prove section needs one :::proof block',
      });
    }
    if (proofDirectives.length > 1) {
      issues.push({
        severity: 'error',
        code: 'proof-duplicate',
        line: proveSection.line,
        message: `${proofDirectives.length} proof blocks; exactly one`,
      });
    }
    const proof = proofDirectives[0];
    if (proof) {
      const built = buildProof(proof);
      issues.push(...built.issues);
    }
    // A checkbox before the directive belongs to nothing.
    const firstProofLine = proof?.line ?? Number.POSITIVE_INFINITY;
    for (const entry of proveSection.lines) {
      if (entry.line >= firstProofLine) break;
      if (/^[-*]\s+\[[ xX]\]/.test(entry.text.trim())) {
        issues.push({
          severity: 'error',
          code: 'checkbox-outside-scope',
          line: entry.line,
          message: 'this checkbox comes before the :::proof block, so no proof owns it',
        });
      }
    }
  }

  // --- check ---------------------------------------------------------------
  const checkSection = sectionOf(parsed, 'تحقّق');
  if (checkSection) {
    const criteria = checkSection.lines
      .map((entry) => ({ text: entry.text.trim(), line: entry.line }))
      .filter((entry) => /^[-*]\s+/.test(entry.text))
      .map((entry) => ({ ...entry, text: entry.text.replace(/^[-*]\s+/, '') }));
    if (criteria.length !== 3) {
      issues.push({
        severity: 'error',
        code: 'criteria-count',
        line: checkSection.line,
        message: `${criteria.length} criteria; exactly three, each starting with «${CRITERION_PREFIX}»`,
      });
    }
    for (const criterion of criteria) {
      if (!criterion.text.startsWith(CRITERION_PREFIX)) {
        issues.push({
          severity: 'error',
          code: 'criteria-prefix',
          line: criterion.line,
          message: `every criterion starts with «${CRITERION_PREFIX}»`,
        });
      }
      if (criterion.text.length > 160) {
        issues.push({
          severity: 'error',
          code: 'criteria-long',
          line: criterion.line,
          message: `the criterion is ${criterion.text.length} characters; 160 at most`,
        });
      }
    }
  }

  // --- every block, everywhere --------------------------------------------
  const otherConversions = parsed.sections
    .filter((section) => section.name !== 'اقرأ')
    .map((section) => toBlocks(section.lines, parsed.directives));
  for (const conversion of otherConversions) issues.push(...conversion.issues);
  const allBlocks = [...read.blocks, ...otherConversions.flatMap((conversion) => conversion.blocks)];
  for (const block of allBlocks) {
    if (block.type === 'image' && block.alt.trim().length === 0) {
      issues.push({
        severity: 'error',
        code: 'image-no-alt',
        line: 1,
        message: 'every image needs alt text',
      });
    }
    if (block.type === 'reveal' && block.blocks.length === 0) {
      // A reveal that hides nothing is a button that does nothing. The nested directive goes inside a
      // longer fence: :::reveal around ::::callout.
      issues.push({
        severity: 'error',
        code: 'reveal-empty',
        line: 1,
        message: 'a reveal needs at least one block inside it: :::reveal{label="..."} around ::::callout',
      });
    }
    if (block.type === 'hotspot') {
      // A point with no name, no explanation, or off the picture is a dot that teaches nothing: the
      // block looks finished either way, so each of those is an error.
      if (block.spots.length === 0) {
        issues.push({
          severity: 'error',
          code: 'hotspot-no-spots',
          line: 1,
          message: 'a hotspot needs at least one spot: - x=12 y=40 | العنوان | الشرح',
        });
      }
      for (const spot of block.spots) {
        if (spot.x < 0 || spot.x > 100 || spot.y < 0 || spot.y > 100) {
          issues.push({
            severity: 'error',
            code: 'hotspot-off-image',
            line: 1,
            message: `the spot «${spot.title}» is at ${spot.x}%,${spot.y}%: both are percentages of the image, 0 to 100`,
          });
        }
        if (!spot.title || !spot.body) {
          issues.push({
            severity: 'error',
            code: 'hotspot-no-text',
            line: 1,
            message: 'every spot needs a title and an explanation: - x=12 y=40 | العنوان | الشرح',
          });
        }
      }
    }
    if (block.type === 'compare') {
      // A slider needs two different pictures and a name for each side: a comparison that shows the
      // same key twice, or two unlabelled images, is a block that looks finished and teaches nothing.
      if (block.beforeAssetId === block.afterAssetId) {
        issues.push({
          severity: 'error',
          code: 'compare-same-key',
          line: 1,
          message: 'compare needs two different images: beforeAssetId and afterAssetId are the same key',
        });
      }
      if (!block.beforeLabel.trim() || !block.afterLabel.trim()) {
        issues.push({
          severity: 'error',
          code: 'compare-no-label',
          line: 1,
          message: 'compare needs beforeLabel and afterLabel: each side has to say what it is',
        });
      }
    }
    if (block.type === 'embed-sim') {
      const allowlist = options.embedHosts;
      if (!isTrustedEmbedHost(block.src, allowlist)) {
        issues.push({
          severity: 'error',
          code: 'embed-host',
          line: 1,
          message:
            'embed-sim source "' +
            block.src +
            '" is not on the embed allowlist: ' +
            (allowlist
              ? 'ask an admin to add the host; only an admin can widen it, and the change is recorded in the audit log'
              : 'ask an admin to add the host; only an admin can widen it, and the change is recorded in the audit log'),
        });
      }
    }
  }

  // --- video needs a transcript or captions --------------------------------
  for (const section of parsed.sections) {
    const converted = toBlocks(section.lines, parsed.directives);
    for (const [index, block] of converted.blocks.entries()) {
      if (block.type !== 'video') continue;
      const next = converted.blocks[index + 1];
      const hasTranscript =
        next !== undefined && next.type === 'paragraph' && /نص الدرس|النص الكامل|transcript/i.test(next.text);
      if (!block.captionsUrl && !hasTranscript) {
        issues.push({
          severity: 'error',
          code: 'video-no-captions',
          line: section.line,
          message: 'a video needs captionsUrl, or a transcript paragraph directly after it',
        });
      }
    }
  }

  // --- images anywhere, including inside a directive body -------------------
  // The proof body is the author's text and can hold an image, and a proof block
  // is skipped by the converter, so the syntax is checked here instead.
  for (const entry of parsed.sections.flatMap((section) => section.lines)) {
    const markdownImage = /!\[([^\]]*)\]\(([^)\s]+)/.exec(entry.text);
    if (markdownImage && (markdownImage[1] ?? '').trim().length === 0) {
      issues.push({
        severity: 'error',
        code: 'image-no-alt',
        line: entry.line,
        message: 'every image needs alt text: ![وصف الصورة](المصدر)',
      });
    }
    if (/^:::image\b/.test(entry.text.trim()) && !/alt\s*=/.test(entry.text)) {
      issues.push({
        severity: 'error',
        code: 'image-no-alt',
        line: entry.line,
        message: 'the :::image directive needs alt="..."',
      });
    }
  }

  // --- links and hype ------------------------------------------------------
  for (const entry of parsed.sections.flatMap((section) => section.lines)) {
    if (UTM.test(entry.text)) {
      issues.push({
        severity: 'error',
        code: 'tracking-link',
        line: entry.line,
        message: 'tracking parameters (utm_, fbclid) are not allowed in lesson links',
      });
    }
  }
  const hype = options.hype ?? DEFAULT_HYPE;
  for (const entry of parsed.sections.flatMap((section) => section.lines)) {
    for (const word of hype) {
      if (hasWord(entry.text, word)) {
        issues.push({
          severity: 'warning',
          code: 'hype',
          line: entry.line,
          message: `praise vocabulary: «${word}». Say what the learner does, not how good it is`,
        });
      }
    }
  }

  return issues;
}

export interface FileReport {
  readonly file: string;
  readonly errors: number;
  readonly warnings: number;
  readonly issues: readonly Issue[];
}

/** One line per file, and one bad file never stops the batch. */
export function lintFiles(
  files: readonly { readonly file: string; readonly source: string }[],
  options: LintOptions = {},
): FileReport[] {
  return files.map(({ file, source }) => {
    let issues: Issue[];
    try {
      issues = lintLesson(source, options);
    } catch (error) {
      issues = [
        {
          severity: 'error',
          code: 'linter-crashed',
          line: 1,
          message: `the linter itself failed on this file: ${error instanceof Error ? error.message : 'unknown'}`,
        },
      ];
    }
    return {
      file,
      errors: issues.filter((issue) => issue.severity === 'error').length,
      warnings: issues.filter((issue) => issue.severity === 'warning').length,
      issues,
    };
  });
}

export function formatReport(report: FileReport): string {
  const head =
    (report.errors === 0 ? 'PASS ' : 'FAIL ') +
    report.file +
    ' (' +
    report.errors +
    ' errors, ' +
    report.warnings +
    ' warnings)';
  const lines = report.issues.map(
    (issue) => `  [${issue.severity}] line ${issue.line} ${issue.code}: ${issue.message}`,
  );
  return [head, ...lines].join('\n');
}

export { words };
