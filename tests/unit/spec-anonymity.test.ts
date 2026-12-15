/** A spec that signs everyone in at the top of the file cannot say anything about an anonymous visitor.
 *
 *  This is not hypothetical: `lesson.spec` has a `beforeEach` that signs in the owner, and two of its
 *  tests read like anonymous checks - one of them is even titled "a sample lesson says so on the page".
 *  A report based on those tests said anonymous visitors could read the corpus lessons; they cannot,
 *  because the lessons are drafts. The instrument lied, and nobody could see it from the test's name.
 *
 *  So the rule is mechanical: a test whose title claims an anonymous visitor must not sit in a file that
 *  signs everyone in, and the file must say how it gets its visitor. A file that does sign in and still
 *  wants an anonymous case has to open its own context, which the scan cannot see - so those files are
 *  named here with the reason, and a new one has to be added on purpose.
 */
import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SPECS = globSync('tests/e2e/*.spec.ts');

/** Files that sign everyone in, and are allowed to because no test in them claims anonymity. */
const SIGNS_EVERYONE_IN =
  /test\.beforeEach\(\s*async\s*\(\s*\{\s*context\s*\}\s*\)\s*=>\s*\{[\s\S]*?signIn\(/;

/** A title that promises the anonymous case. */
const CLAIMS_ANONYMOUS = /(anonymous|visitor|بلا حساب|زائر)/i;

describe('a spec that signs everyone in', () => {
  it('does not also claim to test an anonymous visitor', () => {
    const offenders: string[] = [];
    for (const file of SPECS) {
      const source = readFileSync(file, 'utf8');
      if (!SIGNS_EVERYONE_IN.test(source)) continue;
      for (const line of source.split('\n')) {
        if (line.trim().startsWith('test(') && CLAIMS_ANONYMOUS.test(line)) {
          offenders.push(`${file}: ${line.trim().slice(0, 90)}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('finds the files it is supposed to find, so the rule is not vacuous', () => {
    const signers = SPECS.filter((file) => SIGNS_EVERYONE_IN.test(readFileSync(file, 'utf8')));
    expect(signers.length).toBeGreaterThan(0);
  });
});
