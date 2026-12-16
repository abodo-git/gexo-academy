'use client';

import { useStateWords } from '@/components/ui/state-words';
import { Skeleton } from '@/components/ui/states';

export default function Loading() {
  const t = useStateWords();
  return (
    <div className="flex flex-col gap-6">
      <Skeleton label={t('loading')} lines={2} />
      <Skeleton label={t('loading')} lines={4} />
    </div>
  );
}
