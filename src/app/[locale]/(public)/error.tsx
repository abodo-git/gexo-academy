'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/states';

export default function ErrorBoundary({ reset }: { readonly error: Error; readonly reset: () => void }) {
  const t = useTranslations('states');
  return (
    <ErrorState
      title={t('errorTitle')}
      body={t('errorBody')}
      action={
        <Button type="button" onClick={reset}>
          {t('retry')}
        </Button>
      }
    />
  );
}
