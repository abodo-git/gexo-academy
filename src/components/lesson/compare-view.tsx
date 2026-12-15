'use client';

import { useState } from 'react';

/** Before and after, with one handle between them.
 *
 *  The handle is a range input, not a dragged div: a slider is what the keyboard already knows how
 *  to move (arrows, Home, End), so the block is usable without a pointer and without a second
 *  control. Each picture carries its own label, so the comparison still reads when the images do not
 *  load, and the labels are what a screen reader announces instead of two anonymous pictures. */
export function CompareView({
  beforeSrc,
  afterSrc,
  beforeLabel,
  afterLabel,
  label,
  caption,
}: {
  readonly beforeSrc: string;
  readonly afterSrc: string;
  readonly beforeLabel: string;
  readonly afterLabel: string;
  readonly label: string;
  readonly caption?: string;
}) {
  const [position, setPosition] = useState(50);

  return (
    <figure className="my-4 m-0 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="relative overflow-hidden rounded-[var(--radius-sm)]">
        {/* The "after" image is the whole box; the "before" one is clipped to the handle. */}
        <img src={afterSrc} alt={afterLabel} className="m-0 block h-auto w-full" />
        <img
          src={beforeSrc}
          alt={beforeLabel}
          className="absolute inset-0 m-0 block h-full w-full object-cover"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={position}
        aria-label={label}
        onChange={(event) => setPosition(Number(event.target.value))}
        className="mt-3 w-full"
      />
      <div className="mt-1 flex items-center justify-between text-[length:var(--fs-xs)] text-[var(--ink-muted)]">
        <span>{beforeLabel}</span>
        <span>{afterLabel}</span>
      </div>
      {caption ? (
        <figcaption className="mt-2 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
