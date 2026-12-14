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

    // Which stage the reader is in: the last one whose top has passed a line a third of
    // the way down. An IntersectionObserver with a rootMargin was the clever version and
    // it left the rail behind when the page was scrolled to a heading - the observer only
    // reports changes, so a stage already on screen when it started never announced
    // itself.
    const read = (): void => {
      // At the end of the page the reader is at the last stage, whatever the last
      // section's top says: a short final section never reaches the line, and a rail that
      // stops one stage short of the bottom is wrong when it matters.
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atBottom) {
        setActive(sections[sections.length - 1]?.id ?? STAGES[0].id);
        return;
      }
      const line = window.innerHeight * 0.34;
      let current = sections[0]?.id ?? STAGES[0].id;
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= line) current = section.id;
      }
      setActive(current);
    };

    read();
    window.addEventListener('scroll', read, { passive: true });
    window.addEventListener('resize', read);
    return () => {
      window.removeEventListener('scroll', read);
      window.removeEventListener('resize', read);
    };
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
            onClick={() => setActive(stage.id)}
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
