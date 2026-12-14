import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { type Actor, can, ROLES } from '@/lib/policy';
import { getActor } from '@/lib/session';
import { listPeopleWithRoles } from '@/modules/admin/roles';
import { grantRoleAction, grantRoleByEmailAction, revokeRoleAction } from './actions';

/** Who holds which role. The owner's page and nobody else's: a person who may not change roles
 *  gets the same 404 as a stranger, because a route that only one role uses does not have to
 *  confirm it exists for everyone else. */
export default async function RolesPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ locale: string }>;
  readonly searchParams: Promise<{ readonly done?: string }>;
}) {
  const { locale } = await params;
  const { done } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'roles' });

  const actor: Actor | null = await getActor();
  if (!can(actor, 'role:manage')) notFound();

  const people = await listPeopleWithRoles(actor);

  return (
    <section>
      <h1 className="text-[length:var(--fs-2xl)] font-bold">{t('title')}</h1>
      <p className="mt-1 text-[var(--ink-muted)]">{t('lead')}</p>

      {done ? (
        <p
          role="status"
          className="mt-4 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] p-3"
        >
          {t(`done_${done}`)}
        </p>
      ) : null}

      <form
        action={grantRoleByEmailAction}
        className="mt-6 flex flex-wrap items-end gap-2"
        data-testid="grant-form"
      >
        <input type="hidden" name="locale" value={locale} />
        <label htmlFor="email" className="flex flex-col text-[length:var(--fs-sm)] font-semibold">
          {t('emailLabel')}
          <input
            id="email"
            name="email"
            type="email"
            required
            className="mt-1 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-2 font-normal"
          />
        </label>
        <label htmlFor="role" className="flex flex-col text-[length:var(--fs-sm)] font-semibold">
          {t('roleLabel')}
          <select
            id="role"
            name="role"
            className="mt-1 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface)] p-2 font-normal"
          >
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-4 py-2 font-semibold"
        >
          {t('grantSubmit')}
        </button>
      </form>

      {people.length === 0 ? (
        <p className="mt-4 text-[var(--ink-muted)]">{t('empty')}</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3" data-testid="role-people">
          {people.map((person) => (
            <li
              key={person.id}
              data-testid="role-person"
              data-email={person.email}
              className="rounded-[var(--radius-sm)] border border-[var(--line)] p-3"
            >
              <p className="font-semibold">{person.email}</p>
              <p className="mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]" data-testid="role-held">
                {person.roles.join(' · ')}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ROLES.map((role) => {
                  const held = person.roles.includes(role);
                  return (
                    <form key={role} action={held ? revokeRoleAction : grantRoleAction}>
                      <input type="hidden" name="locale" value={locale} />
                      <input type="hidden" name="userId" value={person.id} />
                      <input type="hidden" name="role" value={role} />
                      <button
                        type="submit"
                        className="rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-alt)] px-2 py-1 text-[length:var(--fs-sm)]"
                      >
                        {held ? t('revoke', { role }) : t('grant', { role })}
                      </button>
                    </form>
                  );
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
