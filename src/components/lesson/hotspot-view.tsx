'use client';

import { useState } from 'react';

/** Points on a picture, each one a button that shows its explanation.
 *
 *  Every spot is a `<button>`, so Enter and Space already work and the tab order follows the order the
 *  author wrote. Nothing is revealed on hover: a touch screen has no hover, and a keyboard has no
 *  pointer. The list under the picture is the same text as a plain list - the alternative for anyone
 *  who cannot use the buttons, and the thing that still teaches when the image does not load. */
export function HotspotView({
  src,
  alt,
  spots,
  spotsLabel,
}: {
  readonly src: string;
  readonly alt: string;
  readonly spots: readonly {
    readonly x: number;
    readonly y: number;
    readonly title: string;
    readonly body: string;
  }[];
  readonly spotsLabel: string;
}) {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <figure className="my-4 m-0 rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="relative">
        <img src={src} alt={alt} className="m-0 block h-auto w-full rounded-[var(--radius-sm)]" />
        {spots.map((spot, index) => (
          <button
            key={`${spot.title}-${index}`}
            type="button"
            aria-expanded={open === index}
            aria-label={spot.title}
            onClick={() => setOpen(open === index ? null : index)}
            className="absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[var(--surface)] bg-[var(--ink)] text-[length:var(--fs-xs)] font-bold text-[var(--surface)]"
            style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
          >
            {index + 1}
          </button>
        ))}
      </div>
      {open !== null && spots[open] ? (
        <div
          data-testid="hotspot-panel"
          className="mt-3 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          <p className="m-0 font-bold text-[var(--ink)]">{spots[open].title}</p>
          <p className="m-0 mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{spots[open].body}</p>
        </div>
      ) : null}
      <figcaption className="mt-3 text-[length:var(--fs-xs)] text-[var(--ink-faint)]">
        <span className="font-semibold">{spotsLabel}</span>
        <ol className="mt-1 mb-0 flex list-decimal flex-col gap-1 ps-5">
          {spots.map((spot, index) => (
            <li key={`${spot.title}-list-${index}`}>
              <span className="font-semibold">{spot.title}</span>: {spot.body}
            </li>
          ))}
        </ol>
      </figcaption>
    </figure>
  );
}
