import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Field } from '@/components/ui/field';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/states';

/**
 * The design page: tokens and base components in one place, and the four states every
 * screen owes the reader shown side by side instead of described.
 *
 * It is a page for whoever builds this app, so it does not exist in a production build:
 * a learner who wandered in would see a page about the product rather than the product.
 */
export const dynamic = 'force-dynamic';
const COLORS = [
  ['ground', 'Ground'],
  ['surface', 'Surface'],
  ['surface-alt', 'Surface alt'],
  ['ink', 'Ink'],
  ['ink-muted', 'Ink muted'],
  ['ink-faint', 'Ink faint'],
  ['line', 'Line'],
  ['line-strong', 'Line strong'],
  ['accent', 'Accent'],
  ['accent-soft', 'Accent soft'],
  ['ok', 'OK'],
  ['bad', 'Bad'],
  ['warn-bg', 'Warn ground'],
  ['warn-ink', 'Warn ink'],
] as const;

const TYPE = [
  ['--fs-h1', 'H1'],
  ['--fs-h2', 'H2'],
  ['--fs-h3', 'H3'],
  ['--fs-lg', 'Large'],
  ['--fs-base', 'Body'],
  ['--fs-sm', 'Small'],
  ['--fs-xs', 'Fine'],
] as const;

const SHAPE = [
  ['--radius-sm', 'Radius small'],
  ['--radius', 'Radius'],
  ['--radius-lg', 'Radius large'],
  ['--space', 'Space unit'],
  ['--wrap', 'Wrap'],
  ['--measure', 'Measure'],
] as const;

export default async function DesignPage({ params }: { readonly params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (process.env.NODE_ENV === 'production') notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: 'design' });

  return (
    <div className="flex flex-col gap-12">
      <section>
        <h1>{t('title')}</h1>
        <p className="mt-3 text-[var(--ink-muted)]">{t('lead')}</p>
      </section>

      <section>
        <h2 className="mb-4">{t('colors')}</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
          {COLORS.map(([token, label]) => (
            <li
              key={token}
              className="overflow-hidden rounded-[var(--radius-sm)] border border-[var(--line)]"
            >
              <div style={{ background: `var(--${token})` }} className="h-12" />
              <p className="m-0 px-2 py-1.5 text-[length:var(--fs-xs)] text-[var(--ink-muted)]">{label}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-4">{t('type')}</h2>
        <div className="flex flex-col gap-3">
          {TYPE.map(([token, label]) => (
            <p key={token} className="m-0" style={{ fontSize: `var(${token})` }}>
              {label} <span className="text-[length:var(--fs-xs)] text-[var(--ink-faint)]">{token}</span>
            </p>
          ))}
          <h2>{t('sampleHeading')}</h2>
          <p className="m-0">{t('sampleBody')}</p>
        </div>
      </section>

      <section>
        <h2 className="mb-4">{t('space')}</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 text-[length:var(--fs-sm)] sm:grid-cols-3">
          {SHAPE.map(([token, label]) => (
            <li key={token} className="rounded-[var(--radius-sm)] bg-[var(--surface-alt)] px-3 py-2">
              {label}: <span dir="ltr">{token}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-4">{t('components')}</h2>
        <div className="flex flex-wrap items-center gap-3">
          <Button>{t('buttonPrimary')}</Button>
          <Button variant="secondary">{t('buttonSecondary')}</Button>
          <Button variant="ghost">{t('buttonSecondary')}</Button>
          <Button disabled>{t('buttonPrimary')}</Button>
        </div>
        <div className="mt-6 max-w-[46ch]">
          <Field id="sample-email" label={t('fieldLabel')} hint={t('fieldHint')} />
        </div>
        <div className="mt-6 flex flex-col gap-2">
          <Callout tone="tip">{t('calloutTip')}</Callout>
          <Callout tone="warning">{t('calloutWarning')}</Callout>
          <Callout tone="note">{t('calloutNote')}</Callout>
        </div>
      </section>

      <section>
        <h2 className="mb-4">{t('states')}</h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          <div>
            <p className="m-0 mb-2 text-[length:var(--fs-xs)] font-bold text-[var(--ink-faint)]">loading</p>
            <Skeleton label={t('skeleton')} lines={3} />
          </div>
          <div>
            <p className="m-0 mb-2 text-[length:var(--fs-xs)] font-bold text-[var(--ink-faint)]">empty</p>
            <EmptyState title={t('title')} body={t('sampleBody')} />
          </div>
          <div>
            <p className="m-0 mb-2 text-[length:var(--fs-xs)] font-bold text-[var(--ink-faint)]">error</p>
            <ErrorState
              title={t('title')}
              body={t('sampleBody')}
              action={<Button variant="secondary">{t('buttonSecondary')}</Button>}
            />
          </div>
          <div>
            <p className="m-0 mb-2 text-[length:var(--fs-xs)] font-bold text-[var(--ink-faint)]">done</p>
            <div className="rounded-[var(--radius)] border border-[var(--line)] bg-[var(--surface)] p-4">
              <p className="m-0 font-bold">{t('sampleHeading')}</p>
              <p className="m-0 mt-1 text-[length:var(--fs-sm)] text-[var(--ink-muted)]">{t('sampleBody')}</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
