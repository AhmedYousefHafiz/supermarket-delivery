import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { QueryState } from '../../../shared/components/QueryState';
import { deleteCategory, listAdminCategories, saveCategory } from '../api/catalogApi';
import type { AdminCategory } from '../api/catalogApi';

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

interface FormState {
  slug: string;
  nameAr: string;
  nameEn: string;
  sortOrder: string;
  isActive: boolean;
}
const EMPTY: FormState = { slug: '', nameAr: '', nameEn: '', sortOrder: '0', isActive: true };

export function CatalogCategoriesPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: listAdminCategories,
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] });

  const reset = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
  };

  const save = useMutation({
    mutationFn: () =>
      saveCategory(
        {
          slug: form.slug.trim(),
          nameAr: form.nameAr.trim(),
          nameEn: form.nameEn.trim(),
          sortOrder: Number(form.sortOrder),
          isActive: form.isActive,
        },
        editing ?? undefined,
      ),
    onSuccess: () => {
      reset();
      void refresh();
    },
  });
  const remove = useMutation({ mutationFn: deleteCategory, onSuccess: () => void refresh() });

  const startEdit = (c: AdminCategory) => {
    save.reset();
    setEditing(c);
    setFormError(null);
    setForm({
      slug: c.slug,
      nameAr: c.nameAr,
      nameEn: c.nameEn,
      sortOrder: String(c.sortOrder),
      isActive: c.isActive,
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const order = Number(form.sortOrder);
    if (!form.nameAr.trim() || !form.nameEn.trim()) return setFormError(t('catalog.errors.names'));
    if (!editing && !SLUG_PATTERN.test(form.slug.trim())) {
      return setFormError(t('catalog.errors.slug'));
    }
    if (!Number.isInteger(order) || order < 0) return setFormError(t('catalog.errors.sort'));
    setFormError(null);
    save.mutate();
  };

  const confirmDelete = (c: AdminCategory) => {
    if (window.confirm(t('catalog.confirmDelete', { name: c.nameEn }))) remove.mutate(c.id);
  };

  const text = (key: 'slug' | 'nameAr' | 'nameEn' | 'sortOrder', label: string, dir?: 'ltr') => (
    <div>
      <label htmlFor={`cat-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`cat-${key}`}
        dir={dir}
        value={form[key]}
        disabled={key === 'slug' && Boolean(editing)}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={`${inputClass} text-start disabled:bg-slate-100`}
      />
    </div>
  );

  const error =
    formError ?? (save.isError ? getApiErrorMessage(save.error, t('common.error')) : null);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('catalog.categoriesTitle')}</h1>
      <form
        onSubmit={submit}
        noValidate
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <h2 className="font-semibold">
          {editing ? t('catalog.editCategory') : t('catalog.addCategory')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('nameEn', t('catalog.nameEn'))}
          {text('nameAr', t('catalog.nameAr'))}
          {text('slug', t('catalog.slug'), 'ltr')}
          {text('sortOrder', t('catalog.sortOrder'), 'ltr')}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
          />
          {t('catalog.active')}
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={save.isPending}
            className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {editing ? t('customers.save') : t('catalog.createCategory')}
          </button>
          {editing && (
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

      {remove.isError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {getApiErrorMessage(remove.error, t('common.error'))}
        </p>
      )}
      <QueryState isLoading={isLoading} isError={isError}>
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {data?.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div>
                <p className="font-semibold">
                  {c.nameEn} · {c.nameAr}
                </p>
                <p dir="ltr" className="text-start text-slate-500">
                  {c.slug} · #{c.sortOrder}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!c.isActive && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                    {t('catalog.inactive')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => startEdit(c)}
                  className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                >
                  {t('customers.editAction')}
                </button>
                <button
                  type="button"
                  onClick={() => confirmDelete(c)}
                  className="rounded-lg border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50"
                >
                  {t('catalog.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </QueryState>
    </div>
  );
}
