import { Outlet } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LanguageSwitcher } from '../components/LanguageSwitcher';

export function AuthLayout() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-linear-to-b from-brand-50 via-milk to-sky-soft p-4">
      <div className="absolute end-4 top-4">
        <LanguageSwitcher />
      </div>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-2xl">
          🥛
        </div>
        <h1 className="text-2xl font-bold text-slate-900">{t('app.name')}</h1>
        <p className="text-sm text-slate-500">{t('app.tagline')}</p>
      </div>
      <main className="w-full max-w-sm rounded-3xl border border-brand-100 bg-white p-6 shadow-md">
        <Outlet />
      </main>
    </div>
  );
}
