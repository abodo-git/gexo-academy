import type { LegalPage } from '@/content/legal';

/** One legal page, drawn the same way twice: the draft notice first, because that is the thing a reader has to know
 *  before they read a sentence of it, then the sections. */
export function LegalPageView({
  page,
  notice,
  testId,
}: {
  readonly page: LegalPage;
  readonly notice: string;
  readonly testId: string;
}) {
  return (
    <article className="flex flex-col gap-8" data-testid={`legal-${testId}`}>
      <header>
        <h1 className="m-0 text-[length:var(--fs-h1)]">{page.title}</h1>
        <p className="mt-2 mb-0 text-[var(--ink-muted)]">{page.lead}</p>
        <p
          role="note"
          data-testid="legal-draft"
          className="mt-4 mb-0 rounded-[var(--radius)] border border-[var(--warn-line)] bg-[var(--warn-bg)] p-3 text-[var(--warn-ink)]"
        >
          {notice}
        </p>
      </header>
      {page.sections.map((section) => (
        <section key={section.heading} className="flex flex-col gap-2">
          <h2 className="m-0 text-[length:var(--fs-h3)] font-bold">{section.heading}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph} className="m-0 text-[var(--ink-muted)]">
              {paragraph}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}
