/**
 * The guard on the completion column.
 *
 * `progress.state` and `progress.completed_at` are where a lesson's finish is written,
 * and `syncCompletion` is the only function allowed to write them. That is not a style
 * preference: this feature broke three times today - a rule asked at one door and not the
 * other, a state kept instead of derived, then a state that went up and never came down -
 * and every one of those was a second place setting the same column.
 *
 * A fourth place will arrive later, quietly, the way the third did. So the rule is
 * checked instead of remembered: this scans the source for a write to either column
 * outside `proofs.ts`, and a test fails on it.
 *
 * Pure and text-in, so the test can feed it a violation it invented and see it caught.
 */

const WRITER = 'src/modules/lessons/proofs.ts';

const WRITE_BLOCK = /\.(set|values)\(\s*\{([\s\S]*?)\}\s*\)/g;
const COMPLETION_FIELD = /^\s*(state|completedAt)\s*:/m;

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}

export function completionWritesOutsideSync(files: readonly SourceFile[]): string[] {
  const offenders: string[] = [];
  for (const file of files) {
    if (file.path === WRITER) continue;
    for (const match of file.text.matchAll(WRITE_BLOCK)) {
      const block = match[2] ?? '';
      if (COMPLETION_FIELD.test(block)) offenders.push(`${file.path}: ${match[0].slice(0, 60)}`);
    }
  }
  return offenders;
}
