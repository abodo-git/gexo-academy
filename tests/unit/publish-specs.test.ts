import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The specs that publish may only publish one lesson, and must always put it back.
 *
 *  Why this is a test and not a note: two specs of mine published real lessons, failed
 *  before their own restore step, and left a lesson public for every spec that ran after
 *  them - `lesson.spec` and `chain.spec` then failed on state they never created. Isolation
 *  that lives in a habit comes back the first time someone writes a spec after me.
 *
 *  The rule: a spec that publishes names the fixture lesson and nothing else, and restores
 *  inside a `finally`. */

const FIXTURE = 'start-05-challenge';
const PUBLISHES = /\/api\/editor\/publish|'انشر'/;
const SLUG = /start-0[0-9]-[a-z-]+/g;

function specFiles(): { path: string; text: string }[] {
  return readdirSync('tests/e2e')
    .filter((name) => name.endsWith('.spec.ts'))
    .map((name) => ({ path: 'tests/e2e/' + name, text: readFileSync('tests/e2e/' + name, 'utf8') }));
}

describe('the specs that publish', () => {
  it('publish the fixture lesson and nothing else', () => {
    const offenders: string[] = [];
    for (const file of specFiles()) {
      if (!PUBLISHES.test(file.text)) continue;
      const slugs = new Set(file.text.match(SLUG) ?? []);
      for (const slug of slugs) if (slug !== FIXTURE) offenders.push(file.path + ' publishes ' + slug);
    }
    expect(offenders).toEqual([]);
  });

  it('always put the lesson back, in a finally', () => {
    const offenders: string[] = [];
    for (const file of specFiles()) {
      if (!PUBLISHES.test(file.text)) continue;
      if (!file.text.includes('finally')) offenders.push(file.path + ' has no finally');
    }
    expect(offenders).toEqual([]);
  });

  it('has at least one spec that publishes, so the rule is not vacuous', () => {
    expect(specFiles().filter((file) => PUBLISHES.test(file.text)).length).toBeGreaterThan(0);
  });
});
