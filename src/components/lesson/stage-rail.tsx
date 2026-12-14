'use client';

import { useEffect, useState } from 'react';

/** The four stages of a lesson, fixed at the top of the player.
 *
 *  Ref 04 says the lesson player carries "أربع حالات في شريط خطوات علوي ثابت:
 *  اقرأ · نفّذ · أثبت · تحقّق" - a sticky rail, not four headings somewhere down the
 *  page. It tells a reader where they are and how much is left without scrolling back.
 *
 *  The active stage is read from what is on screen rather than from a click, so it stays
 *  right when the reader scrolls or lands on an anchor. A client component only because
 *  that is the one thing the server cannot know. */

const STAGES = [
  { id: 'read', key: 'sectionRead' },
  { id: 'do', key: 'sectionDo' },
  { id: 'prove', key: 'sectionProve' },
  { id: 'check', key: 'sectionCheck' },
] as const;

export function StageRail({ labels }: { readonly labels: Readonly<Record<string, string>> }) {
  const [active, setActive] = useState<string>(STAGES[0].id);

  useEffect(() => {
    const sections = STAGES.map((stage) => document.getElementById(stage.id)).filter(
      (element): element is HTMLElement => element !== null,
    );
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length === 0) return;
        setActive(visible[visible.length - 1]?.target.id ?? STAGES[0].id);
      },
      { rootMargin: '-20% 0px -60% 0px', threshold: 0 },
    );

    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, []);

  return (
    <nav
      aria-label={labels.railLabel}
      className="sticky top-0 z-10 -mx-5 mb-2 flex gap-1 overflow-x-auto border-b border-[var(--line)] bg-[var(--surface)] px-5 py-2"
    >
      {STAGES.map((stage, index) => {
        const current = stage.id === active;
        return (
          <a
            key={stage.id}
            href={`#${stage.id}`}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-1.5 rounded-[var(--radius-sm)] px-2.5 py-1 text-[length:var(--fs-sm)] no-underline"
            style={{
              color: current ? 'var(--accent-ink)' : 'var(--ink-muted)',
              background: current ? 'var(--accent)' : 'transparent',
              fontWeight: current ? 600 : 400,
            }}
          >
            <span aria-hidden="true" style={{ opacity: 0.7 }}>
              {index + 1}
            </span>
            {labels[stage.key]}
          </a>
        );
      })}
    </nav>
  );
}
