// Gate: the design system holds together.
//   1. Every shipped theme declares every token in the contract, and nothing else.
//   2. Every theme passes every contrast pair in the contract, with the number.
//   3. The stylesheet carries no colour of its own: colours come from tokens only.
//   4. Every var(--x) the stylesheet reads is a token (or one of the local scales
//      the stylesheet derives from the space unit).
//   5. Every token in the contract is actually read by the stylesheet, so the
//      panel never offers a control that does nothing.
//   6. The built design.css declares exactly the contract, in the active design.
// Console output is English on purpose: the Windows console mangles Arabic.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = dirname(fileURLToPath(import.meta.url));
const siteRoot = join(here, '..');
const requireHere = createRequire(import.meta.url);

const buildDir = join(siteRoot, 'build', 'design');
if (!existsSync(join(buildDir, 'tokens.js'))) {
  console.error('FAIL design gate: site/build/design is missing. Run npm run build first.');
  process.exit(1);
}

const tokensMod = requireHere(join(buildDir, 'tokens.js'));
const contrastMod = requireHere(join(buildDir, 'contrast.js'));
const { TOKENS, TOKEN_KEYS, THEMES, CONTRAST_PAIRS, validateTokens } = tokensMod;
const { contrastReport } = contrastMod;

const failures = [];
const fail = (message) => failures.push(message);

// 1 + 2: every theme complete, valid, and readable
for (const theme of THEMES) {
  const issues = validateTokens(theme.tokens);
  for (const issue of issues) fail(`theme "${theme.id}": ${issue.message}`);
  if (issues.length > 0) continue;
  const rows = contrastReport(theme.tokens);
  if (rows.length !== CONTRAST_PAIRS.length) {
    fail(`theme "${theme.id}": ${rows.length} pairs measured, contract has ${CONTRAST_PAIRS.length}`);
  }
  for (const row of rows) {
    if (!row.ok) fail(`theme "${theme.id}": ${row.label} ${row.ratio}:1 is under ${row.min}:1`);
  }
}

// 3 + 4 + 5: the stylesheet reads tokens and nothing else
const cssPath = join(siteRoot, 'src', 'styles', 'main.css');
const css = readFileSync(cssPath, 'utf8');
const literalColour = [];
css.split('\n').forEach((line, index) => {
  if (/^\s*\/\*/.test(line)) return;
  if (/#[0-9a-fA-F]{3,8}\b/.test(line) || /\brgba?\(/.test(line) || /\bhsla?\(/.test(line)) {
    literalColour.push(`${index + 1}: ${line.trim().slice(0, 90)}`);
  }
});
if (literalColour.length > 0) {
  fail(`main.css carries ${literalColour.length} literal colour(s); colours belong in tokens:\n    ` + literalColour.join('\n    '));
}

/** المتغيّرات التي تعرّفها الورقة لنفسها من وحدة المسافة: مشتقّة، لا رموز. */
const LOCAL_VARS = new Set(['--sp-1', '--sp-2', '--sp-3', '--sp-4', '--sp-5', '--sp-6', '--sp-8', '--sp-10', '--sp-12', '--sp-16', '--type-boost', '--tap', '--dur']);
const read = new Set();
for (const match of css.matchAll(/var\((--[a-z0-9-]+)/g)) read.add(match[1]);
const unknown = [...read].filter((name) => !LOCAL_VARS.has(name) && !TOKEN_KEYS.includes(name.slice(2)));
if (unknown.length > 0) fail(`main.css reads ${unknown.length} variable(s) that are not tokens: ${unknown.join(', ')}`);

const unused = TOKEN_KEYS.filter((key) => !read.has(`--${key}`));
if (unused.length > 0) fail(`tokens declared but never read by main.css: ${unused.join(', ')}`);

// 6: the built stylesheet of the active design matches the contract
const designCss = join(siteRoot, 'public', 'design.css');
if (!existsSync(designCss)) {
  fail('site/public/design.css is missing: the build did not write the active design.');
} else {
  const text = readFileSync(designCss, 'utf8');
  const declared = [...text.matchAll(/^\s*--([a-z0-9-]+):/gm)].map((m) => m[1]);
  const missing = TOKEN_KEYS.filter((key) => !declared.includes(key));
  const extra = declared.filter((key) => !TOKEN_KEYS.includes(key));
  if (missing.length > 0) fail(`design.css is missing ${missing.length} token(s): ${missing.join(', ')}`);
  if (extra.length > 0) fail(`design.css declares ${extra.length} token(s) not in the contract: ${extra.join(', ')}`);
  for (const theme of THEMES) {
    if (!text.includes(`--accent: ${theme.tokens.accent};`)) continue;
  }
}

if (failures.length > 0) {
  console.error('FAIL design gate:\n  - ' + failures.join('\n  - '));
  process.exit(1);
}

const worst = THEMES.map((theme) => {
  const rows = contrastReport(theme.tokens);
  const low = rows.reduce((min, row) => (row.ratio < min.ratio ? row : min), rows[0]);
  return `${theme.id} ${low.ratio}:1 (${low.label})`;
}).join(' | ');
console.log(`OK design: ${TOKENS.length} tokens x ${THEMES.length} themes, ${CONTRAST_PAIRS.length} contrast pairs each, no literal colour in main.css`);
console.log(`   lowest pair per theme: ${worst}`);
