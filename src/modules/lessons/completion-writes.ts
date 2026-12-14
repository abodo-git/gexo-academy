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
/** The same write spelled as SQL, looked for inside string literals only: a Drizzle
 *  `.set({ state })` is code, and matching code here would flag the one legitimate writer
 *  and every reader. A column named through a variable is the shape this cannot see, and
 *  that one stays named in the decision record rather than pretended away. */
const SQL_STATEMENT = /\b(?:UPDATE|INSERT\s+INTO)\b[^;]{0,500}/gi;
const SQL_WRITES_COLUMN = /\b(?:state|completed_at)\b/i;
const SQL_IS_A_WRITE = /\b(?:SET|VALUES)\b|\(/i;

function writesTheColumnInSql(text: string): boolean {
  for (const statement of text.matchAll(SQL_STATEMENT)) {
    const sql = statement[0];
    if (SQL_WRITES_COLUMN.test(sql) && SQL_IS_A_WRITE.test(sql)) return true;
  }
  return false;
}
const STRING_LITERAL = /'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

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
    for (const literal of file.text.matchAll(STRING_LITERAL)) {
      if (writesTheColumnInSql(literal[0])) offenders.push(`${file.path}: a raw SQL write to the column`);
    }
  }
  return offenders;
}
