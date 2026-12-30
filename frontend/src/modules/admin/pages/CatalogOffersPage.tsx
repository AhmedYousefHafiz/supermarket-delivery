import { useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { QueryState } from '../../../shared/components/QueryState';
import { IMAGE_TYPES, MAX_IMAGE_BYTES, uploadProductImage } from '../api/catalogApi';
import { deleteOffer, listOffers, saveOffer } from '../api/offersApi';
import type { Offer } from '../api/offersApi';

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

interface FormState {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  imageUrl: string;
  endsAt: string;
  sortOrder: string;
  isActive: boolean;
}
const EMPTY: FormState = {
  titleAr: '',
  titleEn: '',
  descriptionAr: '',
  descriptionEn: '',
  imageUrl: '',
  endsAt: '',
  sortOrder: '0',
  isActive: true,
};

/** Formats an ISO time for `<input type="datetime-local">` (local zone, minute precision). */
function toLocalInput(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CatalogOffersPage() {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading, isError } = useQuery({ queryKey: ['offers'], queryFn: listOffers });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['offers'] });

  const reset = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
  };

  const save = useMutation({
    mutationFn: () =>
      saveOffer(
        {
          titleAr: form.titleAr.trim(),
          titleEn: form.titleEn.trim(),
          descriptionAr: form.descriptionAr.trim() || null,
          descriptionEn: form.descriptionEn.trim() || null,
          imageUrl: form.imageUrl || null,
          endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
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
  const remove = useMutation({ mutationFn: deleteOffer, onSuccess: () => void refresh() });

  const startEdit = (o: Offer) => {
    save.reset();
    setEditing(o);
    setFormError(null);
    setForm({
      titleAr: o.titleAr,
      titleEn: o.titleEn,
      descriptionAr: o.descriptionAr ?? '',
      descriptionEn: o.descriptionEn ?? '',
      imageUrl: o.imageUrl ?? '',
      endsAt: o.endsAt ? toLocalInput(o.endsAt) : '',
      sortOrder: String(o.sortOrder),
      isActive: o.isActive,
    });
  };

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

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const order = Number(form.sortOrder);
    if (!form.titleAr.trim() || !form.titleEn.trim()) {
      return setFormError(t('offersAdmin.errors.titles'));
    }
    if (!Number.isInteger(order) || order < 0) return setFormError(t('catalog.errors.sort'));
    if (form.endsAt && new Date(form.endsAt).getTime() <= Date.now()) {
      return setFormError(t('offersAdmin.errors.endsAt'));
    }
    setFormError(null);
    save.mutate();
  };

  const confirmDelete = (o: Offer) => {
    if (window.confirm(t('catalog.confirmDelete', { name: o.titleEn }))) remove.mutate(o.id);
  };

  const text = (
    key: 'titleEn' | 'titleAr' | 'descriptionEn' | 'descriptionAr' | 'sortOrder' | 'endsAt',
    label: string,
    type = 'text',
    dir?: 'ltr',
  ) => (
    <div>
      <label htmlFor={`offer-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`offer-${key}`}
        type={type}
        dir={dir}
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
      <h1 className="text-2xl font-bold">{t('offersAdmin.title')}</h1>
      <form
        onSubmit={submit}
        noValidate
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <h2 className="font-semibold">{editing ? t('offersAdmin.edit') : t('offersAdmin.add')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {text('titleEn', t('offersAdmin.titleEn'))}
          {text('titleAr', t('offersAdmin.titleAr'))}
          {text('descriptionEn', t('offersAdmin.descriptionEn'))}
          {text('descriptionAr', t('offersAdmin.descriptionAr'))}
          {text('endsAt', t('offersAdmin.endsAt'), 'datetime-local', 'ltr')}
          {text('sortOrder', t('catalog.sortOrder'), 'text', 'ltr')}
        </div>
        <div className="space-y-2">
          <span className="block text-sm font-medium">{t('catalog.image')}</span>
          {form.imageUrl && (
            <img
              src={form.imageUrl}
              alt={t('catalog.imagePreview')}
              className="h-40 w-full rounded-lg border border-slate-200 object-cover"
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
            disabled={save.isPending || uploading}
            className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {editing ? t('customers.save') : t('offersAdmin.create')}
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
        {data && data.length === 0 && (
          <p className="py-6 text-center text-slate-500">{t('offersAdmin.empty')}</p>
        )}
        <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
          {data?.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 p-3 text-sm">
              <div className="flex min-w-0 items-center gap-3">
                {o.imageUrl ? (
                  <img src={o.imageUrl} alt="" className="h-12 w-20 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-12 w-20 items-center justify-center rounded-lg bg-brand-50 text-xl">
                    🔥
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate font-semibold">
                    {o.titleEn} · {o.titleAr}
                  </p>
                  <p className="text-slate-500">
                    #{o.sortOrder}
                    {o.endsAt &&
                      ` · ${t('offersAdmin.endsAt')}: ${new Date(o.endsAt).toLocaleString(i18n.language)}`}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!o.isActive && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold">
                    {t('catalog.inactive')}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => startEdit(o)}
                  className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                >
                  {t('customers.editAction')}
                </button>
                <button
                  type="button"
                  onClick={() => confirmDelete(o)}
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
