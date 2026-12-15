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
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq, inArray } from 'drizzle-orm';
import { assets } from '@/db/schema';
import { db } from '@/lib/db';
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
