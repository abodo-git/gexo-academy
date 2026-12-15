/**
 * What the editor offers an author instead of a key typed from memory.
 *
 * Two facts, in the order that matters: the keys with bytes behind them (the ones an author can use
 * now), and the keys this lesson names that nothing is stored for (the ones that will break the page).
 * A key that is both stored and named appears once, as stored: the list is a picker, not a report.
 */
export interface PickableKey {
  readonly key: string;
  readonly stored: boolean;
  /** The lessons that name a key with no bytes, so the editor can say which lesson to fix. */
  readonly namedBy: readonly string[];
}

export function pickableKeys(
  stored: readonly string[],
  named: readonly { readonly key: string; readonly lessons: readonly { readonly title: string }[] }[],
): readonly PickableKey[] {
  const byKey = new Map<string, PickableKey>();
  for (const key of stored) byKey.set(key, { key, stored: true, namedBy: [] });
  for (const entry of named) {
    const existing = byKey.get(entry.key);
    const titles = entry.lessons.map((lesson) => lesson.title);
    if (existing) continue;
    byKey.set(entry.key, { key: entry.key, stored: false, namedBy: titles });
  }
  return [...byKey.values()].sort((a, b) => {
    if (a.stored !== b.stored) return a.stored ? -1 : 1;
    return a.key.localeCompare(b.key);
  });
}
