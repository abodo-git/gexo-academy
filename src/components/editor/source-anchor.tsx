'use client';

import { useEffect } from 'react';
import { lineRange } from '@/modules/content/step-anchor';

/** Put the cursor on the line the report was about, once the page has drawn.
 *
 *  A textarea cannot be scrolled to an anchor by the browser, so this does what a person would: selects the line,
 *  which scrolls it into view, and leaves the text alone. Nothing is focused on a phone keyboard's terms until the
 *  person taps, so `preventScroll` keeps the page where it was. */
export function SourceAnchor({
  textareaId,
  source,
  line,
}: {
  readonly textareaId: string;
  readonly source: string;
  readonly line: number;
}) {
  useEffect(() => {
    const textarea = document.getElementById(textareaId);
    if (!(textarea instanceof HTMLTextAreaElement)) return;
    const { start, end } = lineRange(textarea.value || source, line);
    textarea.focus({ preventScroll: true });
    textarea.setSelectionRange(start, end);
    // The line's own offset inside the textarea, so it is on screen without moving the page.
    const lineHeight = Number.parseFloat(getComputedStyle(textarea).lineHeight || '20');
    textarea.scrollTop = Math.max(0, (line - 3) * lineHeight);
  }, [textareaId, source, line]);

  return null;
}
