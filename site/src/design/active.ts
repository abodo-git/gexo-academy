/**
 * التصميم الفعّال: ملفّ واحد تكتبه اللوحة، ويقرأه بناء الموقع وخادمه.
 *
 * المسار هو نفسه مسار الأسعار في الشكل: اللوحة تكتب، والموقع يقرأ، ولا نسخة
 * ثانية في أي مكان. غياب الملفّ ليس خطأً: الموقع يقع على التصميم المشحون.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_THEME_ID, TOKEN_KEYS, defaultTokens, themeById, tokenCss, validateTokens, type Tokens } from './tokens';

/** نسبي إلى جذر site/، كما في مسار الأسعار. */
export const DESIGN_FILE = join('data', 'export', 'design.json');

export interface SavedDesign {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  /** التصميمات المشحونة لا تُحذف؛ ما يضيفه هو يُحذف. */
  readonly builtIn?: boolean;
  readonly tokens: Tokens;
}

export interface DesignFile {
  readonly schemaVersion: 1;
  readonly active: string;
  readonly designs: readonly SavedDesign[];
  readonly generatedAt: string;
}

export interface ActiveDesign {
  readonly id: string;
  readonly name: string;
  readonly note: string;
  readonly tokens: Tokens;
  /** panel: من ملفّ اللوحة. default: التصميم المشحون، لأن الملفّ غائب أو مرفوض. */
  readonly source: 'panel' | 'default';
  readonly path: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** يقرأ الملفّ ويعيده، أو null إن غاب أو لم يطابق الشكل. */
export function readDesignFile(filePath: string): DesignFile | null {
  if (!existsSync(filePath)) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
  if (!isRecord(raw) || raw['schemaVersion'] !== 1) return null;
  const active = raw['active'];
  const designs = raw['designs'];
  if (typeof active !== 'string' || !Array.isArray(designs)) return null;
  const parsed: SavedDesign[] = [];
  for (const entry of designs) {
    if (!isRecord(entry)) return null;
    const id = entry['id'];
    const name = entry['name'];
    const tokens = entry['tokens'];
    if (typeof id !== 'string' || typeof name !== 'string' || !isRecord(tokens)) return null;
    const issues = validateTokens(tokens);
    if (issues.length > 0) return null;
    parsed.push({
      id,
      name,
      note: typeof entry['note'] === 'string' ? entry['note'] : undefined,
      builtIn: entry['builtIn'] === true,
      tokens: tokens as Tokens,
    });
  }
  return {
    schemaVersion: 1,
    active,
    designs: parsed,
    generatedAt: typeof raw['generatedAt'] === 'string' ? raw['generatedAt'] : '',
  };
}

/** التصميم الذي يُبنى ويُخدم الآن. */
export function resolveActive(siteRoot: string): ActiveDesign {
  const filePath = join(siteRoot, DESIGN_FILE);
  const file = readDesignFile(filePath);
  const chosen = file?.designs.find((design) => design.id === file.active);
  if (file && chosen) {
    return {
      id: chosen.id,
      name: chosen.name,
      note: chosen.note ?? '',
      tokens: chosen.tokens,
      source: 'panel',
      path: filePath,
    };
  }
  const theme = themeById(DEFAULT_THEME_ID);
  return {
    id: DEFAULT_THEME_ID,
    name: theme?.name ?? DEFAULT_THEME_ID,
    note: theme?.note ?? '',
    tokens: defaultTokens(),
    source: 'default',
    path: existsSync(filePath) ? filePath : null,
  };
}

/** ملفّ design.css: قيم التصميم الفعّال وحده، بلا بنية. */
export function designCss(tokens: Tokens): string {
  return `/* Gexo Academy — التصميم الفعّال. يُولَّد من site/src/design/tokens.ts؛ لا يُحرَّر بيد. */\n${tokenCss(tokens)}`;
}

/** تصميم كامل من قيم جزئية: الناقص من التصميم المشحون، لا من التخمين. */
export function completeDesign(tokens: Record<string, string>, base: Tokens = defaultTokens()): Tokens {
  const out: Record<string, string> = {};
  for (const key of TOKEN_KEYS) out[key] = tokens[key] ?? base[key] ?? '';
  return out;
}
