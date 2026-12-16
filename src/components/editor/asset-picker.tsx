'use client';

import { useState } from 'react';

/** The keys an author can use, beside the box they are writing in.
 *
 *  The button does the ordinary thing - it puts the key where the cursor is - and it does not depend on
 *  the clipboard: a refused clipboard permission would leave a keyboard user with nothing, so the
 *  insert happens in the textarea itself, and the key is left selected so it can be copied by hand. */
export function AssetPicker({
  keys,
  labels,
}: {
  readonly keys: readonly {
    readonly key: string;
    readonly stored: boolean;
    /** A signed, expiring link to the bytes. Built on the server: the signature needs the app's secret, and a
     *  client component must never hold it. */
    readonly url: string;
    readonly namedBy: readonly string[];
  }[];
  readonly labels: {
    readonly title: string;
    readonly use: string;
    readonly noBytes: string;
    readonly empty: string;
  };
}) {
  const [done, setDone] = useState<string | null>(null);

  const insert = (key: string): void => {
    const box = document.getElementById('source');
    if (!(box instanceof HTMLTextAreaElement)) return;
    box.focus();
    const start = box.selectionStart ?? box.value.length;
    const end = box.selectionEnd ?? start;
    box.setRangeText(key, start, end, 'end');
    box.setSelectionRange(start, start + key.length);
    setDone(key);
  };

  return (
    <section className="mt-6 rounded-[var(--radius-sm)] border border-[var(--line)] p-3">
      <p className="m-0 font-semibold">{labels.title}</p>
      {keys.length === 0 ? (
        <p className="m-0 mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{labels.empty}</p>
      ) : (
        <ul className="mt-2 flex list-none flex-col gap-2 p-0">
          {keys.map((entry) => (
            <li key={entry.key} data-testid="picker-key" className="flex items-center gap-3">
              {entry.stored ? (
                <img src={entry.url} alt="" className="h-8 w-12 rounded-[var(--radius-sm)] object-cover" />
              ) : (
                <span className="h-8 w-12 rounded-[var(--radius-sm)] border border-dashed border-[var(--warn-ink)]" />
              )}
              <span className="font-mono text-[length:var(--fs-sm)]">{entry.key}</span>
              {entry.stored ? null : (
                <span className="text-[length:var(--fs-xs)] text-[var(--warn-ink)]">
                  {labels.noBytes}
                  {entry.namedBy.length > 0 ? ` — ${entry.namedBy.join(' · ')}` : ''}
                </span>
              )}
              <button
                type="button"
                onClick={() => insert(entry.key)}
                className="ms-auto rounded-[var(--radius-sm)] border border-[var(--line-strong)] px-3 py-1 text-[length:var(--fs-xs)]"
              >
                {labels.use}
              </button>
            </li>
          ))}
        </ul>
      )}
      {done ? (
        <p role="status" className="m-0 mt-2 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
          {done}
        </p>
      ) : null}
    </section>
  );
}
