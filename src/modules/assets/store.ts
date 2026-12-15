/**
 * Where an image lives once it is accepted: a row that says what it is, and bytes on disk.
 *
 * Two rules keep this small and safe:
 * - the type comes from `acceptImage`, which sniffs the first bytes; what the upload claimed is
 *   never used;
 * - the key is checked against the same shape a block's `assetId` must have, so a key can never
 *   walk out of the directory it is stored in. `safeKey` is exported and tested with traversal
 *   attempts, because "it comes from our own form" is not a guarantee.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { assets, lessons, lessonVersions } from '@/db/schema';
import { db } from '@/lib/db';
import { withChallenges } from '@/modules/catalog/lesson-kind';
import { acceptImage, type ImageKind, type ImageRule, ruleFor } from '@/modules/assets/rules';

/** Where the bytes go. A directory, not a bucket: the deployment story is a mounted volume. */
export const ASSET_DIR = process.env.ASSET_DIR ?? '.dev/assets';

const KEY = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A key a block may name, or null. No dots, no slashes, no leading dash: nothing that could
 *  escape the directory or be read as a path. */
export function safeKey(key: string): string | null {
  if (!KEY.test(key)) return null;
  if (key.length > 60) return null;
  return key;
}

export type StoreRefusal = 'bad-key' | 'too-large' | 'not-an-image' | 'empty';

export interface StoredAsset {
  readonly key: string;
  readonly rule: ImageRule;
  readonly byteSize: number;
}

export async function putAsset(
  key: string,
  bytes: Uint8Array,
  createdBy: string | null,
): Promise<
  { readonly ok: true; readonly asset: StoredAsset } | { readonly ok: false; readonly reason: StoreRefusal }
> {
  const safe = safeKey(key);
  if (!safe) return { ok: false, reason: 'bad-key' };

  const accepted = acceptImage(bytes);
  if (!accepted.ok) return { ok: false, reason: accepted.reason };

  // The same key uploaded again replaces the image: an editor fixing a picture should not have to
  // invent a new name and edit every lesson that points at the old one. The row is updated, and the
  // file is overwritten - a second upload of the same key is a correction, not a conflict.
  const existing = await db.select({ id: assets.id }).from(assets).where(eq(assets.key, safe)).limit(1);

  mkdirSync(ASSET_DIR, { recursive: true });
  // The file is named by the key, which `safeKey` has already proved is words and hyphens.
  writeFileSync(join(ASSET_DIR, `${safe}.${accepted.rule.extension}`), bytes);

  const values = {
    kind: accepted.rule.kind,
    mime: accepted.rule.mime,
    byteSize: bytes.length,
    createdBy,
  };
  if (existing[0]) {
    await db.update(assets).set(values).where(eq(assets.key, safe));
  } else {
    await db.insert(assets).values({ key: safe, ...values });
  }

  return { ok: true, asset: { key: safe, rule: accepted.rule, byteSize: bytes.length } };
}

/** The bytes of an asset, with the rule that says how to serve them. */
export async function readAsset(
  key: string,
): Promise<{ readonly rule: ImageRule; readonly bytes: Uint8Array } | null> {
  const safe = safeKey(key);
  if (!safe) return null;
  const rows = await db
    .select({ kind: assets.kind, mime: assets.mime })
    .from(assets)
    .where(eq(assets.key, safe))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  // The stored kind is one of the three the rules know; a row that says anything else is refused
  // rather than guessed at.
  const kinds: readonly ImageKind[] = ['png', 'jpeg', 'webp'];
  if (!kinds.includes(row.kind as ImageKind)) return null;
  const rule = ruleFor(row.kind as ImageKind);
  try {
    return { rule, bytes: readFileSync(join(ASSET_DIR, `${safe}.${rule.extension}`)) };
  } catch {
    return null;
  }
}

/** Which of these keys have bytes behind them. One query for a page, not one per image block. */
export async function existingKeys(keys: readonly string[]): Promise<ReadonlySet<string>> {
  const wanted = keys.map((key) => safeKey(key)).filter((key): key is string => key !== null);
  if (wanted.length === 0) return new Set();
  const rows = await db.select({ key: assets.key }).from(assets).where(inArray(assets.key, wanted));
  return new Set(rows.map((row) => row.key));
}

/** Whether a lesson's image block has something to point at. Used by the renderer. */
export async function assetExists(key: string): Promise<boolean> {
  const safe = safeKey(key);
  if (!safe) return false;
  const rows = await db.select({ id: assets.id }).from(assets).where(eq(assets.key, safe)).limit(1);
  return Boolean(rows[0]);
}

/** One row of the asset list: what is stored, and how big it is. */
export interface AssetRow {
  readonly key: string;
  readonly kind: string;
  readonly mime: string;
  readonly byteSize: number;
  readonly createdAt: Date;
}

export async function listAssets(): Promise<readonly AssetRow[]> {
  return db
    .select({
      key: assets.key,
      kind: assets.kind,
      mime: assets.mime,
      byteSize: assets.byteSize,
      createdAt: assets.createdAt,
    })
    .from(assets)
    .orderBy(desc(assets.createdAt));
}

/** The image keys a lesson's blocks name. Pure, so the rule is testable without a database. */
export function assetKeysOf(content: unknown): string[] {
  const keys = new Set<string>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const block = value as Record<string, unknown>;
    if (block.type === 'image' && typeof block.assetId === 'string') keys.add(block.assetId);
    if (block.type === 'hotspot' && typeof block.assetId === 'string') keys.add(block.assetId);
    if (block.type === 'compare') {
      if (typeof block.beforeAssetId === 'string') keys.add(block.beforeAssetId);
      if (typeof block.afterAssetId === 'string') keys.add(block.afterAssetId);
    }
    for (const entry of Object.values(block)) visit(entry);
  };
  visit(content);
  return [...keys];
}

export interface NamedBy {
  readonly key: string;
  readonly lessons: readonly { readonly slug: string; readonly title: string; readonly published: boolean }[];
}

/** Which lesson versions name which key, newest version of each lesson only.
 *
 *  One query and one walk: an asset page that asked per row would be a query per image, which is the
 *  shape this file avoids everywhere else. */
export async function keysNamedByLessons(): Promise<readonly NamedBy[]> {
  const rows = await db
    .select({
      slug: lessons.slug,
      title: lessons.title,
      status: lessons.status,
      version: lessonVersions.version,
      content: lessonVersions.content,
    })
    .from(lessonVersions)
    // Any lesson or challenge may name an image, so this reader wants both: the question is "which
    // lesson points at this key", and a challenge points at one the same way.
    .innerJoin(lessons, and(eq(lessons.id, lessonVersions.lessonId), withChallenges()))
    .orderBy(lessons.slug, desc(lessonVersions.version));

  const newest = new Map<string, { slug: string; title: string; published: boolean; content: unknown }>();
  for (const row of rows) {
    if (newest.has(row.slug)) continue;
    newest.set(row.slug, {
      slug: row.slug,
      title: row.title,
      published: row.status === 'published',
      content: row.content,
    });
  }

  const byKey = new Map<string, { slug: string; title: string; published: boolean }[]>();
  for (const lesson of newest.values()) {
    for (const key of assetKeysOf(lesson.content)) {
      const list = byKey.get(key) ?? [];
      list.push({ slug: lesson.slug, title: lesson.title, published: lesson.published });
      byKey.set(key, list);
    }
  }
  return [...byKey.entries()].map(([key, lessonsNamed]) => ({ key, lessons: lessonsNamed }));
}

export type DeleteRefusal = 'bad-key' | 'missing' | 'named-by-lesson';

/** Remove a key's row and its bytes - unless a lesson names it.
 *
 *  The refusal is the feature: deleting an image a lesson points at leaves that lesson with a broken
 *  block, and the person who pressed delete would have no way to see which lesson broke. So the rule is
 *  wider than "published": any lesson version that names the key refuses the delete, and the caller is
 *  told which lessons to edit first. */
export async function deleteAsset(
  key: string,
): Promise<
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: DeleteRefusal; readonly lessons: readonly string[] }
> {
  const safe = safeKey(key);
  if (!safe) return { ok: false, reason: 'bad-key', lessons: [] };

  const named = (await keysNamedByLessons()).find((entry) => entry.key === safe);
  if (named && named.lessons.length > 0) {
    return { ok: false, reason: 'named-by-lesson', lessons: named.lessons.map((lesson) => lesson.title) };
  }

  const rows = await db.select({ kind: assets.kind }).from(assets).where(eq(assets.key, safe)).limit(1);
  const row = rows[0];
  if (!row) return { ok: false, reason: 'missing', lessons: [] };

  await db.delete(assets).where(eq(assets.key, safe));
  const kinds: readonly ImageKind[] = ['png', 'jpeg', 'webp'];
  if (kinds.includes(row.kind as ImageKind)) {
    const rule = ruleFor(row.kind as ImageKind);
    rmSync(join(ASSET_DIR, `${safe}.${rule.extension}`), { force: true });
  }
  return { ok: true };
}
