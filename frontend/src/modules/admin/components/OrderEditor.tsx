import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import type { StaffOrder } from '../../employee/api/ordersApi';
import { listAddresses } from '../api/addressesApi';
import { listAdminProducts } from '../api/catalogApi';
import type { AdminProduct } from '../api/catalogApi';
import { editOrder } from '../api/ordersAdminApi';

interface Line {
  productId: string;
  name: string;
  price?: number;
  quantity: number;
}

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const KEEP = '__keep__';
const CUSTOM = '__custom__';

/** Edit an open order: its items and delivery address. */
export function OrderEditor({ order, onClose }: { order: StaffOrder; onClose: () => void }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const queryClient = useQueryClient();
  const hadCatalogLines = (order.items?.length ?? 0) > 0;

  const [lines, setLines] = useState<Line[]>(
    () =>
      order.items?.map((i) => ({
        productId: i.productId,
        name: i.nameAr,
        price: i.price,
        quantity: i.quantity,
      })) ?? [],
  );
  const [productQuery, setProductQuery] = useState('');
  const [addressChoice, setAddressChoice] = useState(KEEP);
  const [addressText, setAddressText] = useState('');

  const addresses = useQuery({
    queryKey: ['order-editor', 'addresses', order.customer.id],
    queryFn: () => listAddresses(order.customer.id),
  });
  const products = useQuery({
    queryKey: ['order-editor', 'products', productQuery],
    queryFn: () => listAdminProducts('', productQuery),
    enabled: productQuery.trim().length > 0,
  });

  const save = useMutation({
    mutationFn: () => {
      const address =
        addressChoice === CUSTOM
          ? { addressText: addressText.trim() }
          : addressChoice !== KEEP
            ? { addressId: addressChoice }
            : {};
      const items = lines.map((l) => ({ productId: l.productId, quantity: l.quantity }));
      return editOrder(order.id, { ...(items.length > 0 ? { items } : {}), ...address });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['employee', 'orders'] });
      onClose();
    },
  });

  const addProduct = (p: AdminProduct) => {
    setLines((current) =>
      current.some((l) => l.productId === p.id)
        ? current.map((l) => (l.productId === p.id ? { ...l, quantity: l.quantity + 1 } : l))
        : [...current, { productId: p.id, name: p.nameAr, price: p.price, quantity: 1 }],
    );
    setProductQuery('');
  };
  const setQuantity = (productId: string, quantity: number) =>
    setLines((current) =>
      current.map((l) =>
        l.productId === productId ? { ...l, quantity: Math.min(99, Math.max(1, quantity)) } : l,
      ),
    );

  const addressChanged = addressChoice !== KEEP;
  const addressValid =
    !addressChanged || addressChoice !== CUSTOM || addressText.trim().length >= 5;
  // A free-text (e.g. WhatsApp) order can have its address edited without adding products.
  const canSave = addressValid && (lines.length > 0 || (!hadCatalogLines && addressChanged));
  const total = lines.reduce((sum, l) => sum + (l.price ?? 0) * l.quantity, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('orderEditor.editTitle', { code: order.code })}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
    >
      <div className="max-h-[92vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold">{t('orderEditor.editTitle', { code: order.code })}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100"
          >
            ✕
          </button>
        </div>
        <p className="text-sm text-slate-500">
          {t('orderEditor.customer')}: {order.customer.fullName}
        </p>

        <section className="space-y-2">
          <p className="text-sm font-semibold">{t('orderEditor.items')}</p>
          <input
            className={inputClass}
            placeholder={t('orderEditor.searchProduct')}
            aria-label={t('orderEditor.searchProduct')}
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
          />
          {productQuery.trim() && (
            <ul className="max-h-40 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
              {products.data
                ?.filter((p) => p.isActive)
                .map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="flex w-full justify-between px-3 py-2 text-start text-sm hover:bg-slate-50"
                      onClick={() => addProduct(p)}
                    >
                      <span>{p.nameAr}</span>
                      <span className="text-slate-500">{formatCurrency(p.price, language)}</span>
                    </button>
                  </li>
                ))}
            </ul>
          )}
          {lines.length === 0 ? (
            <p className="text-sm text-slate-500">
              {hadCatalogLines ? t('orderEditor.noItems') : t('orderEditor.freeTextNote')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {lines.map((l) => (
                <li key={l.productId} className="flex items-center justify-between gap-2 px-3 py-2">
                  <span className="text-sm">{l.name}</span>
                  <span className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={99}
                      aria-label={t('orderEditor.quantity')}
                      className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-sm"
                      value={l.quantity}
                      onChange={(e) => setQuantity(l.productId, Number(e.target.value) || 1)}
                    />
                    <button
                      type="button"
                      aria-label={t('orderEditor.remove')}
                      className="rounded-lg px-2 py-1 text-red-600 hover:bg-red-50"
                      onClick={() => setLines(lines.filter((x) => x.productId !== l.productId))}
                    >
                      🗑
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {total > 0 && (
            <p className="text-end text-sm font-semibold">
              {t('customer.total')}: {formatCurrency(total, language)}
            </p>
          )}
        </section>

        <section className="space-y-2">
          <label htmlFor="order-address" className="text-sm font-semibold">
            {t('orderEditor.address')}
          </label>
          <select
            id="order-address"
            className={inputClass}
            value={addressChoice}
            onChange={(e) => setAddressChoice(e.target.value)}
          >
            <option value={KEEP}>
              {t('orderEditor.keepAddress')}: {order.address.text}
            </option>
            {addresses.data?.map((a) => (
              <option key={a.id} value={a.id}>
                {[a.label, a.building, a.street, a.area, a.city].filter(Boolean).join(', ')}
              </option>
            ))}
            <option value={CUSTOM}>{t('orderEditor.customAddress')}</option>
          </select>
          {addressChoice === CUSTOM && (
            <input
              className={inputClass}
              aria-label={t('orderEditor.customAddress')}
              value={addressText}
              onChange={(e) => setAddressText(e.target.value)}
            />
          )}
        </section>

        {save.isError && (
          <p role="alert" className="text-sm text-red-600">
            {t('orderEditor.failed')}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={!canSave || save.isPending}
            onClick={() => save.mutate()}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {t('orderEditor.save')}
          </button>
        </div>
      </div>
    </div>
  );
}
