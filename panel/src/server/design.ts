/**
 * التصميم في الخادم: يقرأ العقد من بناء الموقع نفسه ويكتب ملفًّا واحدًا.
 *
 * لا قيمة لون أو مقاس مكتوبة هنا: العقد في site/src/design/tokens.ts، ويُحمَّل
 * من site/build كما تُحمَّل وحدات الأسعار. الخادم هو الكاتب الوحيد للملفّ، والبناء
 * والخدمة قارئان له.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { ContrastRow, DesignState, TokenDef, TokenGroup } from '../shared/design.js';

interface TokenIssue {
  readonly key: string;
  readonly message: string;
}

interface ThemeModule {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly tokens: Record<string, string>;
}

interface TokensModule {
  readonly TOKENS: TokenDef[];
  readonly TOKEN_KEYS: string[];
  readonly GROUP_LABEL: Record<TokenGroup, string>;
  readonly GROUP_HINT: Record<TokenGroup, string>;
  readonly THEMES: ThemeModule[];
  readonly DEFAULT_THEME_ID: string;
  validateTokens(input: Record<string, unknown>): TokenIssue[];
  tokenCss(tokens: Record<string, string>, selector?: string): string;
  defaultTokens(id?: string): Record<string, string>;
  themeById(id: string): ThemeModule | null;
}

interface ContrastModule {
  contrastReport(tokens: Record<string, string>): ContrastRow[];
  failingPairs(tokens: Record<string, string>): ContrastRow[];
}

interface FontsModule {
  readonly FONTS: { id: string; label: string; note: string }[];
}

interface SavedDesign {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  readonly tokens: Record<string, string>;
}

interface DesignFile {
  readonly schemaVersion: 1;
  readonly active: string;
  readonly designs: readonly SavedDesign[];
  readonly generatedAt: string;
}

interface ActiveModule {
  DESIGN_FILE: string;
  readDesignFile(filePath: string): DesignFile | null;
}

const requireHere = createRequire(import.meta.url);

let modules: { tokens: TokensModule; contrast: ContrastModule; fonts: FontsModule; active: ActiveModule } | null | undefined;

export class DesignUnavailable extends Error {}

function load(siteRoot: string) {
  if (modules !== undefined) {
    if (modules === null) throw new DesignUnavailable('بناء الموقع غائب: شغّل npm run build.');
    return modules;
  }
  try {
    modules = {
      tokens: requireHere(path.join(siteRoot, 'build', 'design', 'tokens.js')) as TokensModule,
      contrast: requireHere(path.join(siteRoot, 'build', 'design', 'contrast.js')) as ContrastModule,
      fonts: requireHere(path.join(siteRoot, 'build', 'design', 'fonts.js')) as FontsModule,
      active: requireHere(path.join(siteRoot, 'build', 'design', 'active.js')) as ActiveModule,
    };
    return modules;
  } catch {
    modules = null;
    throw new DesignUnavailable('بناء الموقع غائب: شغّل npm run build.');
  }
}

/** ملفّ التصميم في مجلد التصدير نفسه الذي يحمل ملفّ الأسعار. */
export function designPath(siteRoot: string, configured: string): string {
  return configured;
}

export function readFile(siteRoot: string, filePath: string): DesignFile | null {
  const { active } = load(siteRoot);
  return active.readDesignFile(filePath);
}

/** كل التصميمات: المشحونة أولًا، ثم ما أضافه هو. */
export function designs(siteRoot: string, filePath: string): ThemeModule[] {
  const { tokens } = load(siteRoot);
  const file = readFile(siteRoot, filePath);
  const custom = (file?.designs ?? []).filter((design) => !tokens.THEMES.some((theme) => theme.id === design.id));
  return [
    ...tokens.THEMES.map((theme) => ({ id: theme.id, name: theme.name, note: theme.note, tokens: theme.tokens })),
    ...custom.map((design) => ({ id: design.id, name: design.name, note: design.note ?? '', tokens: design.tokens })),
  ];
}

export function activeId(siteRoot: string, filePath: string): string {
  const { tokens } = load(siteRoot);
  const file = readFile(siteRoot, filePath);
  const all = designs(siteRoot, filePath);
  const wanted = file?.active ?? tokens.DEFAULT_THEME_ID;
  return all.some((design) => design.id === wanted) ? wanted : tokens.DEFAULT_THEME_ID;
}

export function activeTokens(siteRoot: string, filePath: string): Record<string, string> {
  const id = activeId(siteRoot, filePath);
  const found = designs(siteRoot, filePath).find((design) => design.id === id);
  const { tokens } = load(siteRoot);
  return found ? found.tokens : tokens.defaultTokens();
}

export function state(siteRoot: string, filePath: string): DesignState {
  const { tokens, fonts } = load(siteRoot);
  const all = designs(siteRoot, filePath);
  const id = activeId(siteRoot, filePath);
  return {
    tokens: tokens.TOKENS,
    groups: (['color', 'type', 'space', 'shape'] as TokenGroup[]).map((group) => ({
      id: group,
      label: tokens.GROUP_LABEL[group],
      hint: tokens.GROUP_HINT[group],
    })),
    themes: all.map((design) => ({
      id: design.id,
      name: design.name,
      note: design.note,
      builtIn: tokens.THEMES.some((theme) => theme.id === design.id),
      tokens: design.tokens,
    })),
    active: id,
    fonts: fonts.FONTS.map((font) => ({ id: font.id, label: font.label, note: font.note })),
    path: path.relative(process.cwd(), filePath).split(path.sep).join('/'),
    generatedAt: readFile(siteRoot, filePath)?.generatedAt ?? '',
  };
}

export function check(siteRoot: string, input: Record<string, unknown>) {
  const { tokens, contrast } = load(siteRoot);
  const issues = tokens.validateTokens(input);
  const clean: Record<string, string> = {};
  for (const key of tokens.TOKEN_KEYS) {
    const value = input[key];
    clean[key] = typeof value === 'string' ? value : '';
  }
  const rows = issues.length === 0 ? contrast.contrastReport(clean) : [];
  const failing = rows.filter((row) => !row.ok);
  return { issues, contrast: rows, failing, ok: issues.length === 0 && failing.length === 0 };
}

export interface SaveResult {
  state: DesignState;
  check: { issues: TokenIssue[]; contrast: ContrastRow[]; failing: ContrastRow[]; ok: boolean };
}

/**
 * الحفظ: كل تصميم يُتحقّق من عقده ومن تباينه قبل أن يُكتب ملفّ.
 * تصميم يقرأ سيئًا لا يُنشر، وهذا حارس في طريق الحفظ لا نصيحة على الشاشة.
 */
export function save(
  siteRoot: string,
  filePath: string,
  payload: { active: string; designs: { id: string; name: string; note?: string; tokens: Record<string, unknown> }[] },
): SaveResult {
  const { tokens, contrast } = load(siteRoot);
  const issues: TokenIssue[] = [];
  const clean: SavedDesign[] = [];

  const seen = new Set<string>();
  for (const design of payload.designs) {
    if (!/^[a-z0-9-]{2,40}$/.test(design.id)) {
      issues.push({ key: design.id, message: `معرّف التصميم «${design.id}» غير صالح: حروف لاتينية صغيرة وأرقام وشرطة فقط.` });
      continue;
    }
    if (tokens.THEMES.some((theme) => theme.id === design.id)) {
      issues.push({ key: design.id, message: `«${design.name}»: المعرّف ${design.id} محجوز لتصميم مشحون.` });
      continue;
    }
    if (seen.has(design.id)) {
      issues.push({ key: design.id, message: `معرّف مكرّر: ${design.id}.` });
      continue;
    }
    seen.add(design.id);
    const name = design.name.trim();
    if (name === '') {
      issues.push({ key: design.id, message: 'لكل تصميم اسم.' });
      continue;
    }
    const tokenIssues = tokens.validateTokens(design.tokens);
    for (const issue of tokenIssues) {
      issues.push({ key: design.id, message: `«${name}»: ${issue.message}` });
    }
    const resolved: Record<string, string> = {};
    for (const key of tokens.TOKEN_KEYS) {
      const value = design.tokens[key];
      resolved[key] = typeof value === 'string' ? value : '';
    }
    if (tokenIssues.length === 0) {
      const failing = contrast.failingPairs(resolved);
      for (const row of failing) {
        issues.push({
          key: design.id,
          message: `«${name}»: ${row.label} — التباين ${row.ratio}:1 والحدّ ${row.min}:1.`,
        });
      }
    }
    clean.push({ id: design.id, name, note: design.note?.trim() ?? '', tokens: resolved });
  }

  const activeOk =
    payload.active === '' ||
    tokens.THEMES.some((theme) => theme.id === payload.active) ||
    clean.some((design) => design.id === payload.active);
  if (!activeOk) issues.push({ key: 'active', message: `التصميم الفعّال «${payload.active}» غير موجود.` });

  if (issues.length > 0) {
    return { state: state(siteRoot, filePath), check: { issues, contrast: [], failing: [], ok: false } };
  }

  const file: DesignFile = {
    schemaVersion: 1,
    active: payload.active,
    designs: clean,
    generatedAt: new Date().toISOString(),
  };
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(file, null, 2)}\n`, 'utf8');
  const activeTokens = activeTokensAfter(siteRoot, filePath, file);
  return {
    state: state(siteRoot, filePath),
    check: { issues: [], contrast: contrast.contrastReport(activeTokens), failing: [], ok: true },
  };
}

function activeTokensAfter(siteRoot: string, filePath: string, file: DesignFile): Record<string, string> {
  const { tokens } = load(siteRoot);
  const all = [
    ...tokens.THEMES.map((theme) => ({ id: theme.id, tokens: theme.tokens })),
    ...file.designs.map((design) => ({ id: design.id, tokens: design.tokens })),
  ];
  const found = all.find((design) => design.id === file.active);
  return found ? found.tokens : tokens.defaultTokens();
}

/** التصميم الفعّال بشكل الصفحة: يستعمله رسم صفحة الاشتراك عند الطلب. */
export function activeDesign(siteRoot: string, filePath: string) {
  const id = activeId(siteRoot, filePath);
  const found = designs(siteRoot, filePath).find((design) => design.id === id);
  return {
    id,
    name: found?.name ?? id,
    note: found?.note ?? '',
    tokens: found?.tokens ?? activeTokens(siteRoot, filePath),
    source: existsSync(filePath) ? 'panel' : 'default',
    path: existsSync(filePath) ? filePath : null,
  };
}

/** ملفّ design.css لتصميم بعينه: الفعّال، أو معاينة، أو تصميم مشحون. */
export function css(siteRoot: string, filePath: string, id: string | null): string {
  const { tokens } = load(siteRoot);
  if (id) {
    const preview = previews.get(id);
    if (preview && Date.now() - preview.at < PREVIEW_TTL) {
      return `/* preview ${id} */\n${tokens.tokenCss(preview.tokens)}`;
    }
    const found = designs(siteRoot, filePath).find((design) => design.id === id);
    if (found) return `/* design ${found.id} */\n${tokens.tokenCss(found.tokens)}`;
  }
  return `/* design active */\n${tokens.tokenCss(activeTokens(siteRoot, filePath))}`;
}

const PREVIEW_TTL = 60 * 60 * 1000;
const previews = new Map<string, { tokens: Record<string, string>; at: number }>();

/** معاينة حيّة قبل الحفظ: القيم تبقى في الذاكرة، ولا تُكتب في أي ملفّ. */
export function preview(siteRoot: string, input: Record<string, unknown>): { previewId: string } {
  const { tokens } = load(siteRoot);
  const resolved: Record<string, string> = {};
  for (const key of tokens.TOKEN_KEYS) {
    const value = input[key];
    resolved[key] = typeof value === 'string' ? value : '';
  }
  for (const [key, entry] of previews) {
    if (Date.now() - entry.at > PREVIEW_TTL) previews.delete(key);
  }
  if (previews.size > 40) {
    const oldest = [...previews.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) previews.delete(oldest[0]);
  }
  const previewId = `draft-${Math.random().toString(36).slice(2, 10)}`;
  previews.set(previewId, { tokens: resolved, at: Date.now() });
  return { previewId };
}

/** لخانة الطرفية عند التشغيل. */
export function designLine(siteRoot: string, filePath: string): string {
  const id = activeId(siteRoot, filePath);
  const found = designs(siteRoot, filePath).find((design) => design.id === id);
  return `${found?.name ?? id} (${id})${existsSync(filePath) ? '' : ' - shipped default, the panel has not saved one'}`;
}

export function readRaw(filePath: string): string | null {
  try {
    return readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}
