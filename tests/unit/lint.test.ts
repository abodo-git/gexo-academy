import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lintFiles, lintLesson } from '@/content/lmd/lint';

const CASES = join(process.cwd(), 'tests/fixtures/lint-corpus/cases');
const read = (name: string): string => readFileSync(join(CASES, name), 'utf8');
const codes = (name: string, source?: string): string[] =>
  lintLesson(source ?? read(name)).map((issue) => issue.code);

describe('lintLesson: the block registry is the only authority', () => {
  it('refuses an unknown block instead of passing it', () => {
    expect(codes('C5-unknown-block.md')).toContain('block-unknown');
  });

  it('does not accept :::nowhere as the mandatory now block', () => {
    expect(codes('C2-now-prefix.md')).toContain('now-missing');
  });

  it('does not accept :::proofread as the proof', () => {
    expect(codes('C4-proof-prefix.md')).toContain('proof-missing');
  });

  it('refuses an empty now block', () => {
    expect(codes('C3-now-empty.md')).toContain('now-empty');
  });

  it('refuses a read section that is only a now block', () => {
    expect(codes('F7-read-only-now.md')).toContain('read-empty');
  });
});

describe('lintLesson: one error never hides another', () => {
  it('reports the tracking link and the hype word in a file missing a section', () => {
    const found = codes('C8-missing-section-suppresses-global.md');
    expect(found).toContain('section-missing');
    expect(found).toContain('tracking-link');
    expect(found).toContain('hype');
  });
});

describe('lintLesson: the proof rules', () => {
  it('requires accept when the proof is a file', () => {
    const source = read('00-baseline.md').replace(/:::proof\{[^}]*\}/, ':::proof{kind=file review=manual}');
    expect(codes('baseline', source)).toContain('proof-accept');
  });

  it('allows review=auto only where the platform judges without reading content', () => {
    const source = read('00-baseline.md').replace(
      /:::proof\{[^}]*\}/,
      ':::proof{kind=screenshot review=auto}',
    );
    expect(codes('baseline', source)).toContain('proof-review-auto');
  });

  it('allows review=auto on the three kinds the platform can judge without reading', () => {
    const base = read('00-baseline.md');
    const kinds = [
      { attrs: 'kind=classification review=auto', label: 'classification' },
      { attrs: 'kind=link review=auto', label: 'link' },
      { attrs: 'kind=file review=auto accept="xlsx,csv" maxMB=10', label: 'file with accept' },
    ];
    for (const kind of kinds) {
      const source = base.replace(/:::proof\{[^}]*\}/, ':::proof{' + kind.attrs + '}');
      expect(codes('baseline', source), kind.label).not.toContain('proof-review-auto');
    }
  });

  it('refuses a ticked checklist in a proof', () => {
    expect(codes('F9-checkbox-x.md')).toContain('proof-checklist-done');
  });

  it('refuses a checkbox that comes before the proof block', () => {
    expect(codes('F4-checklist-before-directive.md')).toContain('checkbox-outside-scope');
  });
});

describe('lintLesson: media, links, hype', () => {
  it('requires alt text on an image inside the proof body', () => {
    expect(codes('B6-img-no-alt-prove.md')).toContain('image-no-alt');
  });

  it('refuses raw HTML images', () => {
    expect(codes('C9-html-img-no-alt.md')).toContain('raw-html');
  });

  it('refuses an embed host that is not on the allowlist, and names the route', () => {
    const found = lintLesson(read('A18-embed-evil-domain.md'));
    const embed = found.find((issue) => issue.code === 'embed-host');
    expect(embed).toBeDefined();
    expect(embed?.message).toMatch(/admin/);
  });

  it('matches hype words on boundaries, so تكسر is not سر', () => {
    expect(codes('G2-hype-false-positive.md')).not.toContain('hype');
    expect(codes('G1-hype-end-of-line.md')).toContain('hype');
  });

  it('matches a hype word that carries the definite article', () => {
    expect(codes('B7-hype-secret.md')).toContain('hype');
  });

  it('takes a configured hype list, so the vocabulary is not hard-coded', () => {
    expect(lintLesson(read('00-baseline.md'), { hype: ['افتح'] }).map((issue) => issue.code)).toContain(
      'hype',
    );
  });
});

describe('lintFiles: one bad file never stops the batch', () => {
  it('reports the crashing file and still lints the healthy one after it', () => {
    const reports = lintFiles([
      { file: 'F8a-crash.md', source: read('F8a-crash.md') },
      { file: 'F8b-good.md', source: read('F8b-good.md') },
    ]);
    expect(reports).toHaveLength(2);
    expect(reports[0]?.errors).toBeGreaterThan(0);
    expect(reports[1]?.file).toBe('F8b-good.md');
  });

  it('never throws, even on an empty file', () => {
    const reports = lintFiles([{ file: 'empty.md', source: '' }]);
    expect(reports[0]?.errors).toBeGreaterThan(0);
  });
});
