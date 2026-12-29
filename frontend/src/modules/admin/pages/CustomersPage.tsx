import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { QueryState } from '../../../shared/components/QueryState';
import { AddressesPanel } from './AddressesPanel';
import { createCustomer, searchCustomers, updateCustomer } from '../api/customersApi';
import type { Customer, CustomerStatus } from '../api/customersApi';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\+?[\d\s-]{10,16}$/;
const STATUSES: CustomerStatus[] = ['active', 'inactive', 'blocked'];

interface FormState {
  fullName: string;
  mobile: string;
  email: string;
  alternativeMobile: string;
  status: CustomerStatus;
}

const EMPTY: FormState = {
  fullName: '',
  mobile: '',
  email: '',
  alternativeMobile: '',
  status: 'active',
};

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

export function CustomersPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [adding, setAdding] = useState(false);
  const showForm = adding || editing !== null;
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'customers', q, page],
    queryFn: () => searchCustomers(q, page),
  });

  const reset = () => {
    setAdding(false);
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
  };

  const save = useMutation({
    mutationFn: () => {
      const email = form.email.trim();
      const alternativeMobile = form.alternativeMobile.trim();
      if (editing) {
        return updateCustomer(editing.id, {
          fullName: form.fullName.trim(),
          mobile: form.mobile.trim(),
          email: email || null,
          alternativeMobile: alternativeMobile || null,
          status: form.status,
        });
      }
      return createCustomer({
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        email: email || undefined,
        alternativeMobile: alternativeMobile || undefined,
      });
    },
    onSuccess: () => {
      reset();
      void queryClient.invalidateQueries({ queryKey: ['admin', 'customers'] });
    },
  });

  const startAdd = () => {
    save.reset();
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
    setAdding(true);
  };

  const startEdit = (customer: Customer) => {
    save.reset();
    setAdding(false);
    setEditing(customer);
    setErrors({});
    setForm({
      fullName: customer.fullName,
      mobile: customer.mobile,
      email: customer.email ?? '',
      alternativeMobile: customer.alternativeMobile ?? '',
      status: customer.status,
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (form.fullName.trim().length < 2) next.fullName = t('customers.errors.name');
    if (!MOBILE_PATTERN.test(form.mobile.trim())) next.mobile = t('customers.errors.mobile');
    if (form.email.trim() && !EMAIL_PATTERN.test(form.email.trim())) {
      next.email = t('login.errors.emailInvalid');
    }
    if (form.alternativeMobile.trim() && !MOBILE_PATTERN.test(form.alternativeMobile.trim())) {
      next.alternativeMobile = t('customers.errors.mobile');
    }
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  };

  const field = (key: keyof Omit<FormState, 'status'>, label: string, dir?: 'ltr') => (
    <div>
      <label htmlFor={`customer-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`customer-${key}`}
        dir={dir}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        aria-invalid={Boolean(errors[key])}
        className={`${inputClass} text-start`}
      />
      {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('customers.title')}</h1>
        <button
          type="button"
          onClick={startAdd}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          + {t('customers.addNew')}
        </button>
      </div>

      <div className={showForm ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]' : ''}>
        <section className="space-y-3">
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder={t('customers.search')}
            aria-label={t('customers.search')}
            className={inputClass}
          />
          <QueryState isLoading={isLoading} isError={isError}>
            {data && (
              <>
                {data.items.length === 0 ? (
                  <p className="py-6 text-center text-slate-500">{t('customers.empty')}</p>
                ) : (
                  <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
                    {data.items.map((c) => (
                      <li
                        key={c.id}
                        className="flex items-center justify-between gap-3 p-3 text-sm"
                      >
                        <div>
                          <p className="font-semibold">{c.fullName}</p>
                          <p dir="ltr" className="text-start text-slate-500">
                            {c.mobile} · {c.code}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                            {t(`customers.statuses.${c.status}`)}
                          </span>
                          <button
                            type="button"
                            onClick={() => startEdit(c)}
                            className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                          >
                            {t('customers.editAction')}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage(page - 1)}
                    className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-50"
                  >
                    {t('customers.prev')}
                  </button>
                  <span>{t('customers.pageOf', { page, total: data.totalPages })}</span>
                  <button
                    type="button"
                    disabled={page >= data.totalPages}
                    onClick={() => setPage(page + 1)}
                    className="rounded-lg border border-slate-300 px-3 py-1 disabled:opacity-50"
                  >
                    {t('customers.next')}
                  </button>
                </div>
              </>
            )}
          </QueryState>
        </section>
        {showForm && (
          <div className="space-y-6 lg:sticky lg:top-20">
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <h2 className="font-semibold">
                {editing ? t('customers.edit', { code: editing.code }) : t('customers.add')}
              </h2>
              <div className="grid gap-4">
                {field('fullName', t('customers.fullName'))}
                {field('mobile', t('customers.mobile'), 'ltr')}
                {field('email', t('customers.email'), 'ltr')}
                {field('alternativeMobile', t('customers.alternativeMobile'), 'ltr')}
                {editing && (
                  <div>
                    <label htmlFor="customer-status" className="text-sm font-medium text-slate-700">
                      {t('customers.status')}
                    </label>
                    <select
                      id="customer-status"
                      value={form.status}
                      onChange={(e) =>
                        setForm({ ...form, status: e.target.value as CustomerStatus })
                      }
                      className={inputClass}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`customers.statuses.${s}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {save.isError && (
                <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                  {getApiErrorMessage(save.error, t('common.error'))}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={save.isPending}
                  className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {editing ? t('customers.save') : t('customers.create')}
                </button>
                {showForm && (
                  <button
                    type="button"
                    onClick={reset}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-100"
                  >
                    {t('customers.cancel')}
                  </button>
                )}
              </div>
            </form>

            {editing && <AddressesPanel key={editing.id} customerId={editing.id} />}
          </div>
        )}
      </div>
    </div>
  );
}
