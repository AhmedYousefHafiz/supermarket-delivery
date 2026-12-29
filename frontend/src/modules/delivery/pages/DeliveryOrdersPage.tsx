import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { env } from '../../../core/config/env';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { QueryState } from '../../../shared/components/QueryState';
import { OrderTimeline } from '../../../shared/components/OrderTimeline';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { fetchOrders, updateOrderStatus } from '../../employee/api/ordersApi';
import type { StaffOrder } from '../../employee/api/ordersApi';

const MOCK_ORDERS: StaffOrder[] = [
  {
    id: 'm1',
    code: 'ORD-DEMO01',
    status: 'out_for_delivery',
    source: 'app',
    itemsText: '2 x Milk',
    items: [{ productId: 'p1', nameAr: 'لبن', price: 52, quantity: 2 }],
    address: {
      text: '12 Nile St, Maadi, Cairo',
      location: { type: 'Point', coordinates: [31.2357, 30.0444] },
    },
    customer: { id: 'c1', fullName: 'Mona Hassan', mobile: '+201012345678' },
    createdAt: new Date().toISOString(),
  },
];

const directionsUrl = (order: StaffOrder) => {
  const point = order.address.location?.coordinates;
  return point
    ? `https://www.google.com/maps/dir/?api=1&destination=${point[1]},${point[0]}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.address.text)}`;
};

export function DeliveryOrdersPage() {
  const { t, i18n } = useTranslation();
  const language = useUiStore((s) => s.language);
  const [openId, setOpenId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const markDelivered = useMutation({
    mutationFn: (id: string) => updateOrderStatus(id, 'delivered'),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['delivery', 'orders'] }),
  });
  const { data, isLoading, isError } = useQuery({
    queryKey: ['delivery', 'orders'],
    queryFn: () => (env.useMocks ? Promise.resolve(MOCK_ORDERS) : fetchOrders()),
    refetchInterval: 15_000,
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t('delivery.title')}</h1>
        <p className="text-slate-500">{t('delivery.subtitle')}</p>
      </div>
      <QueryState isLoading={isLoading} isError={isError}>
        {data && data.length === 0 && (
          <p className="py-10 text-center text-slate-500">{t('delivery.empty')}</p>
        )}
        <ul className="space-y-3">
          {data?.map((order) => {
            const open = openId === order.id;
            return (
              <li key={order.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : order.id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-start"
                >
                  <span>
                    <span className="block font-semibold">
                      {order.code} · {order.customer.fullName ?? ''}
                    </span>
                    <span className="block text-sm text-slate-500">{order.address.text}</span>
                  </span>
                  <StatusBadge status={order.status} />
                </button>
                {open && (
                  <div className="space-y-3 border-t border-slate-200 p-4 text-sm">
                    <div>
                      <p className="font-semibold">{t('delivery.customer')}</p>
                      <p>{order.customer.fullName}</p>
                      {order.customer.mobile && (
                        <a
                          href={`tel:${order.customer.mobile}`}
                          dir="ltr"
                          className="inline-block text-brand-700 underline"
                        >
                          {order.customer.mobile}
                        </a>
                      )}
                    </div>
                    <div>
                      <p className="font-semibold">{t('delivery.location')}</p>
                      <p>{order.address.text}</p>
                      <a
                        href={directionsUrl(order)}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block rounded-lg bg-brand-600 px-4 py-2 font-semibold text-white hover:bg-brand-700"
                      >
                        🧭 {t('delivery.navigate')}
                      </a>
                    </div>
                    <div>
                      <p className="font-semibold">{t('delivery.items')}</p>
                      {order.items && order.items.length > 0 ? (
                        <ul className="divide-y divide-slate-100">
                          {order.items.map((item) => (
                            <li key={item.productId} className="flex justify-between py-1">
                              <span>
                                {item.quantity} × {item.nameAr}
                                {item.unit ? ` (${item.unit})` : ''}
                              </span>
                              <span>{formatCurrency(item.price * item.quantity, language)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="whitespace-pre-line">{order.itemsText}</p>
                      )}
                      {order.items && order.items.length > 0 && (
                        <p className="mt-1 text-end font-semibold">
                          {t('customer.total')}:{' '}
                          {formatCurrency(
                            order.items.reduce((sum, i) => sum + i.price * i.quantity, 0),
                            language,
                          )}
                        </p>
                      )}
                    </div>
                    {order.statusHistory && <OrderTimeline history={order.statusHistory} />}
                    {order.status === 'out_for_delivery' && (
                      <div>
                        <button
                          type="button"
                          disabled={markDelivered.isPending}
                          onClick={() => markDelivered.mutate(order.id)}
                          className="w-full rounded-xl bg-brand-600 px-4 py-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                        >
                          ✅ {t('delivery.markDelivered')}
                        </button>
                        {markDelivered.isError && (
                          <p role="alert" className="mt-1 text-sm text-red-600">
                            {t('employee.updateFailed')}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-slate-500">
                      {new Date(order.createdAt).toLocaleString(i18n.language)}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </QueryState>
    </div>
  );
}
