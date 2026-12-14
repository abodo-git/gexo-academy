/**
 * The proof block, built once.
 *
 * The linter and the importer both need a Proof object from a :::proof directive,
 * and a rule with two implementations is a rule that will disagree with itself. So
 * the directive becomes a Proof here, and both callers read the same issues.
 */
import { Proof } from '@/content/lesson/schema';
import type { Directive, Issue } from './parse';

export interface BuiltProof {
  readonly proof: Proof | null;
  readonly issues: readonly Issue[];
}

export function buildProof(directive: Directive): BuiltProof {
  const issues: Issue[] = [];
  const bodyLines = directive.body.split('\n').map((line) => line.trim());

  for (const line of bodyLines) {
    if (/^[-*]\s+\[[xX]\]/.test(line)) {
      issues.push({
        severity: 'error',
        code: 'proof-checklist-done',
        line: directive.line,
        message: 'a proof checklist is written - [ ] ; the learner ticks it, the author does not',
      });
    }
  }

  // A criterion may name the lesson that fixes it: `- [ ] فيها موعد بتاريخ → slug`.
  // Two things come out of one line - the words the learner reads, and the link - because
  // a learner reading `start-02-goal-sentence` inside a list of criteria is a bug, not a
  // link.
  const raw = bodyLines
    .filter((line) => /^[-*]\s+\[ \]/.test(line))
    .map((line) => line.replace(/^[-*]\s+\[ \]\s*/, ''));
  const checklist = raw.map((item) => item.split('→')[0]?.trim() ?? item);
  const revisit = raw.map((item, index) => {
    const slug = item.split('→')[1]?.trim();
    return { criterion: checklist[index] ?? '', lessonSlug: slug && slug.length > 0 ? slug : null };
  });
  const prompt = bodyLines.filter((line) => line && !/^[-*]\s+\[[ xX]\]/.test(line)).join(' ');

  const candidate = {
    kind: directive.attrs.kind,
    prompt,
    ...(directive.attrs.accept
      ? {
          accept: {
            types: directive.attrs.accept.split(',').map((type) => type.trim().toLowerCase()),
            maxMB: Number(directive.attrs.maxMB ?? 10),
          },
        }
      : {}),
    checklist,
    revisit,
    review: directive.attrs.review,
  };

  const result = Proof.safeParse(candidate);
  if (!result.success) {
    for (const problem of result.error.issues) {
      const autoRule = /review=auto/.test(problem.message);
      issues.push({
        severity: 'error',
        code: autoRule ? 'proof-review-auto' : 'proof-' + (problem.path.join('.') || 'shape'),
        line: directive.line,
        message: problem.message,
      });
    }
  }

  if (checklist.length > 6) {
    issues.push({
      severity: 'error',
      code: 'proof-checklist-count',
      line: directive.line,
      message: checklist.length + ' checklist items; six at most',
    });
  }
  for (const item of checklist) {
    if (item.length > 140) {
      issues.push({
        severity: 'error',
        code: 'proof-checklist-long',
        line: directive.line,
        message: 'a checklist item is ' + item.length + ' characters; 140 at most',
      });
    }
  }

  return { proof: result.success ? result.data : null, issues };
}
