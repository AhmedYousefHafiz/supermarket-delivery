import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { pick } from '../../../core/i18n/languages';
import { cartTotal, useCartStore } from '../../../core/stores/cartStore';
import { useAuthStore } from '../../../core/stores/authStore';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { MapPicker } from '../../../shared/components/MapPicker';
import type { LatLng } from '../../../shared/components/MapPicker';
import { listAddresses } from '../../admin/api/addressesApi';
import { useStaffOrderStore } from '../../../core/stores/staffOrderStore';
import { createOrderForCustomer } from '../../admin/api/ordersAdminApi';
import { placeOrder } from '../api/customerApi';
import { useShopBase } from '../useShopBase';

export function CartPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const language = useUiStore((s) => s.language);
  const authUser = useAuthStore((s) => s.user);
  const { base, staff } = useShopBase();
  const orderCustomer = useStaffOrderStore((s) => s.customer);
  // Staff order on behalf of the chosen customer; customers order for themselves.
  const user = staff ? orderCustomer : authUser;
  const { lines, setQuantity, clear } = useCartStore();
  const [addressId, setAddressId] = useState('');
  const [addressText, setAddressText] = useState('');
  const [location, setLocation] = useState<LatLng | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);

  const { data: addresses = [] } = useQuery({
    queryKey: ['customer', 'addresses', user?.id],
    queryFn: () => listAddresses(user!.id),
    enabled: Boolean(user),
  });
  const selectedId = addressId || addresses.find((a) => a.isDefault)?.id || addresses[0]?.id || '';
  const useSaved = addresses.length > 0;

  const mutation = useMutation({
    mutationFn: () => {
      const input = {
        items: lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        ...(useSaved ? { addressId: selectedId } : { addressText: addressText.trim() }),
        ...(location ? { location } : {}),
      };
      return staff ? createOrderForCustomer({ ...input, customerId: user!.id }) : placeOrder(input);
    },
    onSuccess: (order) => {
      setPlaced(order.code);
      clear();
      void queryClient.invalidateQueries({ queryKey: ['customer', 'home'] });
      void queryClient.invalidateQueries({ queryKey: ['employee', 'orders'] });
    },
  });

  if (placed) {
    return (
      <div className="space-y-3 py-10 text-center">
        <p className="text-4xl" aria-hidden>
          ✅
        </p>
        <h1 className="text-2xl font-bold">{t('customer.orderPlaced')}</h1>
        <p className="text-slate-600">{t('customer.orderNumber', { id: placed })}</p>
        <Link
          to={staff ? '/employee' : base}
          className="font-medium text-brand-700 hover:underline"
        >
          {staff ? t('orderEditor.backToOrders') : t('customer.backToHome')}
        </Link>
      </div>
    );
  }

  const canSubmit =
    lines.length > 0 &&
    (useSaved ? Boolean(selectedId) : addressText.trim().length >= 5 || location !== null);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('customer.basket')}</h1>
      {lines.length === 0 ? (
        <p className="py-10 text-center text-slate-500">{t('customer.basketEmpty')}</p>
      ) : (
        <>
          <ul className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
            {lines.map(({ product, quantity }) => {
              const name = pick(product.name, language);
              return (
                <li key={product.id} className="flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{name}</p>
                    <p className="text-xs text-slate-500">
                      {formatCurrency(product.price, language)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={t('customer.decrease', { name })}
                      onClick={() => setQuantity(product.id, quantity - 1)}
                      className="h-8 w-8 rounded-lg bg-slate-100 font-bold"
                    >
                      −
                    </button>
                    <span className="w-6 text-center text-sm">{quantity}</span>
                    <button
                      type="button"
                      aria-label={t('customer.increase', { name })}
                      onClick={() => setQuantity(product.id, quantity + 1)}
                      className="h-8 w-8 rounded-lg bg-slate-100 font-bold"
                    >
                      +
                    </button>
                  </div>
                  <span className="w-20 text-end text-sm font-semibold">
                    {formatCurrency(product.price * quantity, language)}
                  </span>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-between text-lg font-bold">
            <span>{t('customer.total')}</span>
            <span>{formatCurrency(cartTotal(lines), language)}</span>
          </div>

          <section className="space-y-2">
            <h2 className="font-semibold">{t('customer.deliverTo')}</h2>
            {useSaved ? (
              <select
                aria-label={t('customer.deliverTo')}
                value={selectedId}
                onChange={(e) => setAddressId(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2"
              >
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>
                    {[a.label, a.street, a.area, a.city].filter(Boolean).join(', ')}
                  </option>
                ))}
              </select>
            ) : (
              <textarea
                aria-label={t('customer.deliverTo')}
                placeholder={t('customer.addressPlaceholder')}
                value={addressText}
                onChange={(e) => setAddressText(e.target.value)}
                rows={2}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2"
              />
            )}
            <MapPicker value={location} onChange={setLocation} />
          </section>

          {mutation.isError && (
            <p role="alert" className="text-sm text-red-600">
              {t('customer.orderFailed')}
            </p>
          )}
          <button
            type="button"
            disabled={!canSubmit || mutation.isPending}
            onClick={() => mutation.mutate()}
            className="w-full rounded-2xl bg-brand-600 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {mutation.isPending ? t('customer.placing') : t('customer.placeOrder')}
          </button>
        </>
      )}
    </div>
  );
}
