import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Actor, can } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { listAudit } from '@/modules/admin/audit';

/** Every administrative change, newest first. `admin` and `owner` read it; anyone else gets the
 *  same 404 as a stranger, like the roles page. */
export default async function AuditPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'audit' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'audit:read')) notFound();

  const rows = await listAudit(actor);
  const when = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', {
    dateStyle: 'short',
    timeStyle: 'short',
  });

  return (
    <section>
      <h1 className="text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
      <p className="mt-1 text-[var(--ink-muted)]">{t('lead')}</p>

      {rows.length === 0 ? (
        <p className="mt-4 text-[var(--ink-muted)]">{t('empty')}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-2" data-testid="audit-list">
          {rows.map((row) => (
            <li
              key={row.id}
              data-testid="audit-row"
              data-action={row.action}
              className="rounded-[var(--radius-sm)] border border-[var(--line)] p-2 text-[length:var(--fs-sm)]"
            >
              <span className="font-semibold">{row.action}</span> · {row.summary} ·{' '}
              {when.format(row.createdAt)} · {row.actorEmail}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
