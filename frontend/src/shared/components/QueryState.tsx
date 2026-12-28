import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface Props {
  isLoading: boolean;
  isError: boolean;
  children: ReactNode;
}

/** Uniform loading/error handling for query-backed screens. */
export function QueryState({ isLoading, isError, children }: Props) {
  const { t } = useTranslation();
  if (isLoading) {
    return (
      <p role="status" className="py-10 text-center text-slate-500">
        {t('common.loading')}
      </p>
    );
  }
  if (isError) {
    return (
      <p role="alert" className="py-10 text-center text-red-600">
        {t('common.error')}
      </p>
    );
  }
  return <>{children}</>;
}

export function SampleDataNotice() {
  const { t } = useTranslation();
  return (
    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
      {t('common.sampleData')}
    </p>
  );
}
