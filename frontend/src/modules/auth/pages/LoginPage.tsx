import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { env } from '../../../core/config/env';
import { useAuthStore } from '../../../core/stores/authStore';
import { login } from '../api/authApi';
import { HOME_BY_ROLE } from '../types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\+?[\d\s-]{10,16}$/;

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});

  const mutation = useMutation({
    mutationFn: () => login(identifier.trim(), password),
    onSuccess: (session) => {
      setSession(session);
      navigate(HOME_BY_ROLE[session.user.role], { replace: true });
    },
  });

  // A leftover customer session must not hide the staff login form.
  if (user && user.role !== 'customer') return <Navigate to={HOME_BY_ROLE[user.role]} replace />;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next = {
      identifier:
        EMAIL_PATTERN.test(identifier.trim()) || MOBILE_PATTERN.test(identifier.trim())
          ? undefined
          : t('login.errors.identifierInvalid'),
      password: password.length >= 8 ? undefined : t('login.errors.passwordShort'),
    };
    setErrors(next);
    if (!next.identifier && !next.password) mutation.mutate();
  };

  const inputClass =
    'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold">{t('login.title')}</h2>
        <p className="text-sm text-slate-500">{t('login.subtitle')}</p>
      </div>

      <div>
        <label htmlFor="identifier" className="text-sm font-medium text-slate-700">
          {t('login.identifier')}
        </label>
        <input
          id="identifier"
          type="text"
          autoComplete="username"
          dir="ltr"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          aria-invalid={Boolean(errors.identifier)}
          className={`${inputClass} text-start`}
        />
        {errors.identifier && <p className="mt-1 text-xs text-red-600">{errors.identifier}</p>}
      </div>

      <div>
        <label htmlFor="password" className="text-sm font-medium text-slate-700">
          {t('login.password')}
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={Boolean(errors.password)}
          className={`${inputClass} text-start`}
        />
        {errors.password && <p className="mt-1 text-xs text-red-600">{errors.password}</p>}
      </div>

      {mutation.isError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {getApiErrorMessage(mutation.error, t('login.errors.failed'))}
        </p>
      )}

      <button
        type="submit"
        disabled={mutation.isPending}
        className="w-full rounded-lg bg-brand-600 py-2.5 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
      >
        {mutation.isPending ? t('login.submitting') : t('login.submit')}
      </button>

      {env.useMocks && <p className="text-xs text-slate-500">{t('login.demoHint')}</p>}

      <p className="text-center text-sm">
        <Link to="/customer/login" className="text-brand-700 underline">
          {t('login.customerLink')}
        </Link>
      </p>
    </form>
  );
}
