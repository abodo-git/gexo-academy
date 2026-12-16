'use client';

import { Button } from '@/components/ui/button';
import { useStateWords } from '@/components/ui/state-words';
import { ErrorState } from '@/components/ui/states';

export default function ErrorBoundary({ reset }: { readonly error: Error; readonly reset: () => void }) {
  const t = useStateWords();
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
