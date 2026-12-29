import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { QueryState } from '../../../shared/components/QueryState';
import {
  deleteProduct,
  listAdminCategories,
  listAdminProducts,
  saveProduct,
} from '../api/catalogApi';
import type { AdminProduct } from '../api/catalogApi';
import { IMAGE_TYPES, MAX_IMAGE_BYTES, uploadProductImage } from '../api/catalogApi';

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

interface FormState {
  nameAr: string;
  nameEn: string;
  categoryId: string;
  price: string;
  compareAtPrice: string;
  offerEndsAt: string;
  unit: string;
  imageUrl: string;
  stock: string;
  isActive: boolean;
}
const EMPTY: FormState = {
  nameAr: '',
  nameEn: '',
  categoryId: '',
  price: '',
  compareAtPrice: '',
  offerEndsAt: '',
  unit: '',
  imageUrl: '',
  stock: '0',
  isActive: true,
};

/** Formats an ISO time for `<input type="datetime-local">` (local zone, minute precision). */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CatalogProductsPage() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const queryClient = useQueryClient();
  const [filterCategory, setFilterCategory] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [uploading, setUploading] = useState(false);

  const onPickImage = async (file: File | undefined) => {
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setFormError(t('catalog.imageInvalid'));
      return;
    }
    setFormError(null);
    setUploading(true);
    try {
      const url = await uploadProductImage(file);
      setForm((f) => ({ ...f, imageUrl: url }));
    } catch (error) {
      setFormError(getApiErrorMessage(error, t('common.error')));
    } finally {
      setUploading(false);
    }
  };
  const showForm = adding || editing !== null;

  const categories = useQuery({ queryKey: ['admin', 'categories'], queryFn: listAdminCategories });
  const products = useQuery({
    queryKey: ['admin', 'products', filterCategory, q],
    queryFn: () => listAdminProducts(filterCategory, q),
  });
  const categoryName = (id: string) => {
    const c = categories.data?.find((x) => x.id === id);
    return c ? (language === 'ar' ? c.nameAr : c.nameEn) : '';
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });

  const reset = () => {
    setAdding(false);
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
  };

  const save = useMutation({
    mutationFn: () =>
      saveProduct(
        {
          nameAr: form.nameAr.trim(),
          nameEn: form.nameEn.trim() || null,
          categoryId: form.categoryId,
          price: Number(form.price),
          compareAtPrice: form.compareAtPrice.trim() ? Number(form.compareAtPrice) : null,
          offerEndsAt:
            form.compareAtPrice.trim() && form.offerEndsAt
              ? new Date(form.offerEndsAt).toISOString()
              : null,
          unit: form.unit.trim() || null,
          imageUrl: form.imageUrl.trim() || null,
          stock: Number(form.stock),
          isActive: form.isActive,
        },
        editing ?? undefined,
      ),
    onSuccess: () => {
      reset();
      void refresh();
    },
  });
  const remove = useMutation({ mutationFn: deleteProduct, onSuccess: () => void refresh() });

  const startAdd = () => {
    save.reset();
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setAdding(true);
  };

  const startEdit = (p: AdminProduct) => {
    save.reset();
    setAdding(false);
    setEditing(p);
    setFormError(null);
    setForm({
      nameAr: p.nameAr,
      nameEn: p.nameEn ?? '',
      categoryId: p.categoryId,
      price: String(p.price),
      compareAtPrice: p.compareAtPrice === undefined ? '' : String(p.compareAtPrice),
      offerEndsAt: p.offerEndsAt ? toLocalInput(p.offerEndsAt) : '',
      unit: p.unit ?? '',
      imageUrl: p.imageUrl ?? '',
      stock: String(p.stock),
      isActive: p.isActive,
    });
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const price = Number(form.price);
    const compare = form.compareAtPrice.trim() ? Number(form.compareAtPrice) : undefined;
    const stock = Number(form.stock);
    if (!form.nameAr.trim()) return setFormError(t('catalog.errors.nameAr'));
    if (!form.categoryId) return setFormError(t('catalog.errors.category'));
    if (!form.price.trim() || !Number.isFinite(price) || price < 0) {
      return setFormError(t('catalog.errors.price'));
    }
    if (compare !== undefined && (!Number.isFinite(compare) || compare < price)) {
      return setFormError(t('catalog.errors.compare'));
    }
    if (compare !== undefined && form.offerEndsAt) {
      const endsAt = new Date(form.offerEndsAt).getTime();
      if (!Number.isFinite(endsAt) || endsAt <= Date.now()) {
        return setFormError(t('catalog.errors.offerEnds'));
      }
    }
    if (!Number.isInteger(stock) || stock < 0) return setFormError(t('catalog.errors.stock'));
    setFormError(null);
    save.mutate();
  };

  const confirmDelete = (p: AdminProduct) => {
    if (window.confirm(t('catalog.confirmDelete', { name: p.nameEn ?? p.nameAr }))) {
      remove.mutate(p.id);
    }
  };

  const text = (
    key: keyof Omit<FormState, 'isActive' | 'categoryId'>,
    label: string,
    dir?: 'ltr',
    type = 'text',
  ) => (
    <div>
      <label htmlFor={`prod-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`prod-${key}`}
        dir={dir}
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={`${inputClass} text-start`}
      />
    </div>
  );

  const error =
    formError ?? (save.isError ? getApiErrorMessage(save.error, t('common.error')) : null);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t('catalog.productsTitle')}</h1>
        <button
          type="button"
          onClick={startAdd}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          + {t('catalog.addNewProduct')}
        </button>
      </div>
      <div className={showForm ? 'grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]' : ''}>
        <section className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('catalog.search')}
              aria-label={t('catalog.search')}
              className={inputClass}
            />
            <select
              aria-label={t('catalog.category')}
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className={`${inputClass} sm:max-w-xs`}
            >
              <option value="">{t('catalog.allCategories')}</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {language === 'ar' ? c.nameAr : c.nameEn}
                </option>
              ))}
            </select>
          </div>
          {remove.isError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {getApiErrorMessage(remove.error, t('common.error'))}
            </p>
          )}
          <QueryState isLoading={products.isLoading} isError={products.isError}>
            {products.data?.length === 0 ? (
              <p className="py-6 text-center text-slate-500">{t('catalog.empty')}</p>
            ) : (
              <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
                {products.data?.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    {p.imageUrl ? (
                      <img
                        src={p.imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xl">
                        🛒
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">
                        {language === 'ar' ? p.nameAr : (p.nameEn ?? p.nameAr)}
                      </p>
                      <p className="text-slate-500">
                        {categoryName(p.categoryId)} · {formatCurrency(p.price, language)}
                        {p.unit ? ` / ${p.unit}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          p.stock > 0 ? 'bg-slate-100' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {t('catalog.stockCount', { count: p.stock })}
                      </span>
                      {!p.isActive && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                          {t('catalog.inactive')}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                      >
                        {t('customers.editAction')}
                      </button>
                      <button
                        type="button"
                        onClick={() => confirmDelete(p)}
                        className="rounded-lg border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50"
                      >
                        {t('catalog.delete')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </QueryState>
        </section>
        {showForm && (
          <form
            onSubmit={submit}
            noValidate
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:sticky lg:top-20"
          >
            <h2 className="font-semibold">
              {editing ? t('catalog.editProduct') : t('catalog.addProduct')}
            </h2>
            <div className="grid gap-4">
              {text('nameAr', t('catalog.nameAr'))}
              {text('nameEn', t('catalog.nameEnOptional'))}
              <div>
                <label htmlFor="prod-category" className="text-sm font-medium text-slate-700">
                  {t('catalog.category')}
                </label>
                <select
                  id="prod-category"
                  value={form.categoryId}
                  onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                  className={inputClass}
                >
                  <option value="">—</option>
                  {categories.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'ar' ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              {text('unit', t('catalog.unit'))}
              {text('price', t('catalog.price'), 'ltr')}
              {text('compareAtPrice', t('catalog.compareAtPrice'), 'ltr')}
              {form.compareAtPrice.trim() &&
                text('offerEndsAt', t('catalog.offerEndsAt'), 'ltr', 'datetime-local')}
              {text('stock', t('catalog.stock'), 'ltr')}
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-medium">{t('catalog.image')}</span>
              {form.imageUrl && (
                <img
                  src={form.imageUrl}
                  alt={t('catalog.imagePreview')}
                  className="h-40 w-full rounded-lg border border-slate-200 object-contain"
                />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50">
                  {uploading
                    ? t('catalog.uploading')
                    : form.imageUrl
                      ? t('catalog.replaceImage')
                      : t('catalog.uploadImage')}
                  <input
                    type="file"
                    accept={IMAGE_TYPES.join(',')}
                    className="sr-only"
                    disabled={uploading}
                    onChange={(e) => {
                      void onPickImage(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {form.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, imageUrl: '' })}
                    className="text-sm text-red-600 hover:underline"
                  >
                    {t('catalog.removeImage')}
                  </button>
                )}
              </div>
              <p className="text-xs text-slate-500">{t('catalog.imageHint')}</p>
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
                {editing ? t('customers.save') : t('catalog.createProduct')}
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
        )}
      </div>
    </div>
  );
}
