import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '../../../core/api/httpClient';
import { MapPicker } from '../../../shared/components/MapPicker';
import { QueryState } from '../../../shared/components/QueryState';
import { createAddress, deleteAddress, listAddresses, updateAddress } from '../api/addressesApi';
import type { Address } from '../api/addressesApi';

interface FormState {
  label: string;
  city: string;
  area: string;
  street: string;
  building: string;
  floor: string;
  apartment: string;
  landmark: string;
  latitude: string;
  longitude: string;
  isDefault: boolean;
}

const EMPTY: FormState = {
  label: '',
  city: '',
  area: '',
  street: '',
  building: '',
  floor: '',
  apartment: '',
  landmark: '',
  latitude: '',
  longitude: '',
  isDefault: false,
};

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';

const toForm = (a: Address): FormState => ({
  label: a.label ?? '',
  city: a.city,
  area: a.area,
  street: a.street,
  building: a.building ?? '',
  floor: a.floor ?? '',
  apartment: a.apartment ?? '',
  landmark: a.landmark ?? '',
  longitude: a.location ? String(a.location.coordinates[0]) : '',
  latitude: a.location ? String(a.location.coordinates[1]) : '',
  isDefault: a.isDefault,
});

const mapsUrl = (a: Address) =>
  a.location
    ? `https://www.google.com/maps?q=${a.location.coordinates[1]},${a.location.coordinates[0]}`
    : null;

export function AddressesPanel({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const queryKey = ['admin', 'addresses', customerId];
  const [editing, setEditing] = useState<Address | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});

  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => listAddresses(customerId),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const reset = () => {
    setEditing(null);
    setForm(EMPTY);
    setErrors({});
  };

  const save = useMutation({
    mutationFn: () => {
      const text = (v: string) => v.trim() || null;
      const hasCoords = form.latitude.trim() !== '' && form.longitude.trim() !== '';
      const base = {
        label: text(form.label),
        city: form.city.trim(),
        area: form.area.trim(),
        street: form.street.trim(),
        building: text(form.building),
        floor: text(form.floor),
        apartment: text(form.apartment),
        landmark: text(form.landmark),
        location: hasCoords
          ? {
              type: 'Point' as const,
              coordinates: [Number(form.longitude), Number(form.latitude)] as [number, number],
            }
          : null,
      };
      if (editing) {
        return updateAddress(customerId, editing.id, {
          ...base,
          ...(form.isDefault && !editing.isDefault ? { isDefault: true } : {}),
        });
      }
      // Create rejects explicit nulls, so drop empty optionals.
      const created = Object.fromEntries(Object.entries(base).filter(([, v]) => v !== null));
      return createAddress(customerId, {
        ...(created as typeof base),
        ...(form.isDefault ? { isDefault: true } : {}),
      });
    },
    onSuccess: () => {
      reset();
      void refresh();
    },
  });

  const makeDefault = useMutation({
    mutationFn: (id: string) => updateAddress(customerId, id, { isDefault: true }),
    onSuccess: () => void refresh(),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteAddress(customerId, id),
    onSuccess: () => {
      reset();
      void refresh();
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    for (const key of ['city', 'area', 'street'] as const) {
      if (!form[key].trim()) next[key] = t('addresses.errors.required');
    }
    const lat = form.latitude.trim();
    const lng = form.longitude.trim();
    if ((lat === '') !== (lng === '')) {
      next.latitude = t('addresses.errors.bothCoords');
    } else if (lat !== '') {
      if (!(Number(lat) >= -90 && Number(lat) <= 90))
        next.latitude = t('addresses.errors.latitude');
      if (!(Number(lng) >= -180 && Number(lng) <= 180))
        next.longitude = t('addresses.errors.longitude');
    }
    setErrors(next);
    if (Object.keys(next).length === 0) save.mutate();
  };

  const field = (key: keyof Omit<FormState, 'isDefault'>, label: string, dir?: 'ltr') => (
    <div>
      <label htmlFor={`address-${key}`} className="text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={`address-${key}`}
        dir={dir}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        aria-invalid={Boolean(errors[key])}
        className={`${inputClass} text-start`}
      />
      {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  const lat = Number(form.latitude);
  const lng = Number(form.longitude);
  const point =
    form.latitude.trim() !== '' &&
    form.longitude.trim() !== '' &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
      ? { lat, lng }
      : null;
  const editingId = editing?.id;
  const others = useMemo(
    () =>
      (data ?? [])
        .filter((a) => a.location && a.id !== editingId)
        .map((a) => ({
          lat: a.location!.coordinates[1],
          lng: a.location!.coordinates[0],
          label: a.label ?? a.street,
        })),
    [data, editingId],
  );

  const actionError = save.error ?? makeDefault.error ?? remove.error;

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="font-semibold">{t('addresses.title')}</h2>

      <QueryState isLoading={isLoading} isError={isError}>
        {data && data.length === 0 && (
          <p className="text-sm text-slate-500">{t('addresses.empty')}</p>
        )}
        <ul className="divide-y divide-slate-200">
          {data?.map((a) => (
            <li
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
            >
              <div>
                <p className="font-semibold">
                  {a.label ?? t('addresses.untitled')}
                  {a.isDefault && (
                    <span className="ms-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-700">
                      {t('addresses.default')}
                    </span>
                  )}
                </p>
                <p className="text-slate-600">
                  {[a.building, a.street, a.area, a.city].filter(Boolean).join(', ')}
                  {a.floor ? ` · ${t('addresses.floor')} ${a.floor}` : ''}
                  {a.apartment ? ` · ${t('addresses.apartment')} ${a.apartment}` : ''}
                </p>
                {mapsUrl(a) && (
                  <a
                    href={mapsUrl(a)!}
                    target="_blank"
                    rel="noreferrer"
                    dir="ltr"
                    className="text-brand-700 underline"
                  >
                    {a.location!.coordinates[1]}, {a.location!.coordinates[0]} ·{' '}
                    {t('addresses.viewMap')}
                  </a>
                )}
              </div>
              <div className="flex gap-2">
                {!a.isDefault && (
                  <button
                    type="button"
                    onClick={() => makeDefault.mutate(a.id)}
                    className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                  >
                    {t('addresses.makeDefault')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(a);
                    setForm(toForm(a));
                    setErrors({});
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1 hover:bg-slate-100"
                >
                  {t('customers.editAction')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(t('addresses.confirmDelete'))) remove.mutate(a.id);
                  }}
                  className="rounded-lg border border-red-300 px-3 py-1 text-red-700 hover:bg-red-50"
                >
                  {t('addresses.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </QueryState>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 border-t border-slate-200 pt-4">
        <h3 className="text-sm font-semibold">
          {editing ? t('addresses.edit') : t('addresses.add')}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('label', t('addresses.label'))}
          {field('city', t('addresses.city'))}
          {field('area', t('addresses.area'))}
          {field('street', t('addresses.street'))}
          {field('building', t('addresses.building'))}
          {field('floor', t('addresses.floor'))}
          {field('apartment', t('addresses.apartment'))}
          {field('landmark', t('addresses.landmark'))}
          {field('latitude', t('addresses.latitude'), 'ltr')}
          {field('longitude', t('addresses.longitude'), 'ltr')}
        </div>
        <MapPicker
          value={point}
          others={others}
          onChange={(p) =>
            setForm({ ...form, latitude: p.lat.toFixed(6), longitude: p.lng.toFixed(6) })
          }
        />
        {(!editing || !editing.isDefault) && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
            />
            {t('addresses.setDefault')}
          </label>
        )}
        {actionError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {getApiErrorMessage(actionError, t('common.error'))}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={save.isPending}
            className="rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {editing ? t('customers.save') : t('addresses.add')}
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
    </section>
  );
}
