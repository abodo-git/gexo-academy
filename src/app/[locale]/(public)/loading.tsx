'use client';

import { useTranslations } from 'next-intl';
import { Skeleton } from '@/components/ui/states';

export default function Loading() {
  const t = useTranslations('states');
  return (
    <div className="flex flex-col gap-6">
      <Skeleton label={t('loading')} lines={2} />
      <Skeleton label={t('loading')} lines={4} />
    </div>
  );
}
