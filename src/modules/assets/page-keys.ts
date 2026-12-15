/**
 * The asset keys one page's blocks name, so the page can ask once which of them have bytes.
 *
 * A block renderer cannot await: it sits in a list inside a server component. So the page
 * collects the keys, asks `existingKeys` once, and hands the answer down. Skipping this step
 * would render every image as missing, which is the one thing the renderer refuses to do
 * quietly.
 */
import type { Block } from '@/content/blocks/registry';

/** Every image key named by these block lists, once each, in the order it first appears. */
export function imageAssetIds(lists: readonly (readonly Block[])[]): string[] {
  const seen = new Set<string>();
  for (const list of lists) {
    for (const block of list) {
      if (block.type === 'image' && block.assetId) seen.add(block.assetId);
      if (block.type === 'hotspot' && block.assetId) seen.add(block.assetId);
      if (block.type === 'compare') {
        if (block.beforeAssetId) seen.add(block.beforeAssetId);
        if (block.afterAssetId) seen.add(block.afterAssetId);
      }
    }
  }
  return [...seen];
}
