/**
 * What a proof's status is, decided without a database or a network.
 *
 * The rule comes from the format: `review` says who decides, and only some kinds can be
 * decided mechanically. Everything else goes to a person, which is the whole point of
 * `needs_review` existing.
 */
import type { Lesson } from '@/content/lesson/schema';

export type ProofStatus = 'submitted' | 'auto_ok' | 'needs_review' | 'accepted' | 'redo';

export interface ProofFile {
  readonly bytes: number;
  readonly mime: string;
  readonly filename: string;
}

export type ProofProblem =
  | 'file-missing'
  | 'file-type'
  | 'file-size'
  | 'file-empty'
  | 'link-failed'
  | 'feedback-missing';

export interface ProofVerdict {
  readonly status: ProofStatus;
  /** A code the page translates; the prose below is for logs and for a reviewer. */
  readonly problem?: ProofProblem;
  readonly reason?: string;
}

const FILE_KINDS = new Set(['file', 'screenshot', 'recording']);

export function needsFile(kind: Lesson['prove']['kind']): boolean {
  return FILE_KINDS.has(kind);
}

/** The size and type rule, taken from the block itself rather than from a constant. */
export function fileProblem(
  proof: Lesson['prove'],
  file: ProofFile | null,
): { problem: ProofProblem; reason: string } | null {
  if (!needsFile(proof.kind)) return null;
  if (!file) return { problem: 'file-missing', reason: 'this proof needs a file' };

  const accept = proof.accept;
  if (accept?.types && accept.types.length > 0) {
    const type = file.mime.toLowerCase();
    const name = file.filename.toLowerCase();
    const allowed = accept.types.some((entry) => {
      const wanted = entry.toLowerCase().trim();
      if (!wanted) return false;
      if (wanted.includes('/')) return type === wanted;
      return name.endsWith('.' + wanted.replace(/^\./, ''));
    });
    if (!allowed) {
      return {
        problem: 'file-type',
        reason: 'the file type is not one this proof accepts: ' + accept.types.join(', '),
      };
    }
  }

  const maxMB = accept?.maxMB ?? 10;
  if (file.bytes > maxMB * 1024 * 1024) {
    return { problem: 'file-size', reason: 'the file is larger than ' + maxMB + 'MB' };
  }
  if (file.bytes === 0) return { problem: 'file-empty', reason: 'the file is empty' };
  return null;
}

/**
 * The status a submission gets before any person looks at it.
 *
 * `auto` is only honest for what the platform can actually check: a file's type and
 * size, or a link that answers. A classification proof has no answer key in the Proof
 * object yet, so it goes to a person rather than being called verified.
 */
export function initialStatus(
  proof: Lesson['prove'],
  input: { readonly file: ProofFile | null; readonly linkAnswers?: boolean },
): ProofVerdict {
  // The block's own accept rule holds whatever `review` says. A lesson that accepts a
  // PDF does not accept an .exe because a person will look at it later: the person is
  // there to judge the work, not to receive a file the lesson refused.
  if (needsFile(proof.kind)) {
    const problem = fileProblem(proof, input.file);
    if (problem) return { status: 'redo', ...problem };
  }

  if (proof.review === 'manual') return { status: 'needs_review' };
  if (proof.review === 'self') return { status: 'submitted' };

  if (needsFile(proof.kind)) return { status: 'auto_ok' };
  if (proof.kind === 'link') {
    return input.linkAnswers
      ? { status: 'auto_ok' }
      : { status: 'redo', problem: 'link-failed', reason: 'the link did not answer' };
  }
  // classification, and anything else the platform cannot read: a person decides.
  return { status: 'needs_review' };
}

/** What a person's decision must carry. A redo with no reason is a wall, not feedback:
 *  the learner gets the same proof back with nothing to change. */
export function reviewProblem(decision: 'accept' | 'redo', feedback: string): ProofProblem | null {
  return decision === 'redo' && feedback.trim().length === 0 ? 'feedback-missing' : null;
}

/**
 * Which of the lesson's criteria a reviewer may mark as missing.
 *
 * Only criteria that exist in the lesson: a crafted request cannot make a learner read a
 * sentence the lesson never carried. Duplicates collapse, and the order is the lesson's,
 * so two reviews of the same proof read the same way.
 */
export function validMissingCriteria(checklist: readonly string[], chosen: readonly string[]): string[] {
  const picked = new Set(chosen);
  return checklist.filter((criterion) => picked.has(criterion));
}
