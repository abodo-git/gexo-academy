/**
 * أنواع لوحة التصميم. أنواع فقط: كل قيمة (رموز، ألوان، حدود التباين) تأتي من
 * site/src/design/tokens.ts عبر الخادم، فلا نسخة ثانية منها هنا.
 */

export type TokenGroup = 'color' | 'type' | 'space' | 'shape';

export type TokenKind = 'color' | 'length' | 'number' | 'font' | 'shadow' | 'ch';

export interface TokenDef {
  key: string;
  label: string;
  group: TokenGroup;
  kind: TokenKind;
  hint: string;
}

export interface FontChoice {
  id: string;
  label: string;
  note: string;
}

export interface ThemePayload {
  id: string;
  name: string;
  note: string;
  builtIn: boolean;
  tokens: Record<string, string>;
}

export interface ContrastRow {
  fg: string;
  bg: string;
  label: string;
  ratio: number;
  min: number;
  ok: boolean;
}

export interface DesignState {
  tokens: TokenDef[];
  groups: { id: TokenGroup; label: string; hint: string }[];
  themes: ThemePayload[];
  active: string;
  fonts: FontChoice[];
  path: string;
  generatedAt: string;
}

export interface DesignCheck {
  issues: { key: string; message: string }[];
  contrast: ContrastRow[];
  failing: ContrastRow[];
  ok: boolean;
}

export interface SavePayload {
  active: string;
  designs: { id: string; name: string; note?: string; tokens: Record<string, string> }[];
}
