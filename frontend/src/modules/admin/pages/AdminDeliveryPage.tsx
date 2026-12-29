import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { QueryState } from '../../../shared/components/QueryState';
import {
  createDeliveryPerson,
  listDeliveryPeople,
  setDeliveryPersonActive,
} from '../api/deliveryApi';

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';
const EMPTY = { fullName: '', email: '', mobile: '', password: '' };

export function AdminDeliveryPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);

  const people = useQuery({ queryKey: ['admin', 'delivery'], queryFn: listDeliveryPeople });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'delivery'] });

  const close = () => {
    setAdding(false);
    setForm(EMPTY);
    setFormError(null);
  };

  const create = useMutation({
    mutationFn: () =>
      createDeliveryPerson({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        password: form.password,
      }),
    onSuccess: () => {
      close();
      void refresh();
    },
  });

  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      setDeliveryPersonActive(id, isActive),
    onSuccess: () => void refresh(),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (form.fullName.trim().length < 2 || !form.email.includes('@') || form.password.length < 10) {
      setFormError(t('delivery.admin.invalid'));
      return;
    }
    setFormError(null);
    create.mutate();
  };

  const field = (key: keyof typeof EMPTY, label: string, type = 'text') => (
    <div>
      <label htmlFor={`driver-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`driver-${key}`}
        type={type}
        dir={key === 'fullName' ? undefined : 'ltr'}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={`${inputClass} text-start`}
      />
    </div>
  );

  const error =
    formError ?? (create.isError ? getApiErrorMessage(create.error, t('common.error')) : null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('delivery.admin.title')}</h1>
        <button
          type="button"
          onClick={() => {
            create.reset();
            setAdding(true);
          }}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          + {t('delivery.admin.add')}
        </button>
      </div>
      <div className={adding ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]' : ''}>
        <QueryState isLoading={people.isLoading} isError={people.isError}>
          {people.data?.length === 0 ? (
            <p className="py-6 text-center text-slate-500">{t('delivery.admin.empty')}</p>
          ) : (
            <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
              {people.data?.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <div>
                    <p className="font-semibold">{p.fullName}</p>
                    <p dir="ltr" className="text-start text-slate-500">
                      {p.email}
                      {p.mobile ? ` · ${p.mobile}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggle.mutate({ id: p.id, isActive: !p.isActive })}
                    className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                  >
                    {p.isActive ? t('delivery.admin.deactivate') : t('delivery.admin.activate')}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </QueryState>
        {adding && (
          <form
            onSubmit={submit}
            noValidate
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-20"
          >
            <h2 className="font-semibold">{t('delivery.admin.createTitle')}</h2>
            {field('fullName', t('customers.fullName'))}
            {field('email', t('delivery.admin.email'), 'email')}
            {field('mobile', t('delivery.admin.mobile'))}
            {field('password', t('delivery.admin.password'), 'password')}
            <p className="text-xs text-slate-500">{t('delivery.admin.passwordHint')}</p>
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={create.isPending}
                className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {t('delivery.admin.create')}
              </button>
              <button
                type="button"
                onClick={close}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100"
              >
                {t('customers.cancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
