import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { OrderTimeline } from '../../../shared/components/OrderTimeline';
import { OrderEditor } from '../../admin/components/OrderEditor';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import type { OrderStatus } from '../../../shared/types';
import { useAuthStore } from '../../../core/stores/authStore';
import { listDeliveryPeople } from '../../admin/api/deliveryApi';
import { assignOrder, updateOrderStatus } from '../api/ordersApi';
import type { StaffOrder } from '../api/ordersApi';

const STATUSES: OrderStatus[] = [
  'pending',
  'preparing',
  'out_for_delivery',
  'delivered',
  'cancelled',
];
const FINAL: OrderStatus[] = ['delivered', 'cancelled'];

export function StaffOrderList({ orders }: { orders: StaffOrder[] }) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      updateOrderStatus(id, status),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['employee', 'orders'] }),
  });

  const [editing, setEditing] = useState<StaffOrder | null>(null);
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const drivers = useQuery({
    queryKey: ['admin', 'delivery'],
    queryFn: listDeliveryPeople,
    enabled: isAdmin,
  });
  const assign = useMutation({
    mutationFn: ({ id, driverId }: { id: string; driverId: string | null }) =>
      assignOrder(id, driverId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['employee', 'orders'] }),
  });

  if (orders.length === 0) {
    return <p className="py-10 text-center text-slate-500">{t('employee.empty')}</p>;
  }

  return (
    <>
      {mutation.isError && (
        <p role="alert" className="mb-2 text-sm text-red-600">
          {t('employee.updateFailed')}
        </p>
      )}
      <ul className="space-y-3">
        {orders.map((order) => (
          <li
            key={order.id}
            className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">
                {order.code} · {order.customer.fullName ?? ''}{' '}
                <span dir="ltr" className="font-normal text-slate-500">
                  {order.customer.mobile}
                </span>
              </p>
              <div className="flex items-center gap-2">
                {order.source === 'whatsapp' && (
                  <span className="rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                    WhatsApp
                  </span>
                )}
                <StatusBadge status={order.status} />
              </div>
            </div>
            <p className="whitespace-pre-line text-sm">{order.itemsText}</p>
            <p className="text-sm text-slate-500">
              {t('employee.address')}: {order.address.text} ·{' '}
              {order.address.location && (
                <>
                  <a
                    href={`https://www.google.com/maps?q=${order.address.location.coordinates[1]},${order.address.location.coordinates[0]}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-700 underline"
                  >
                    {t('addresses.viewMap')}
                  </a>{' '}
                  ·{' '}
                </>
              )}
              {new Date(order.createdAt).toLocaleString(i18n.language)}
            </p>
            {isAdmin && !FINAL.includes(order.status) && (
              <button
                type="button"
                onClick={() => setEditing(order)}
                className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-50"
              >
                ✏️ {t('orderEditor.edit')}
              </button>
            )}
            {order.statusHistory && <OrderTimeline history={order.statusHistory} />}
            {isAdmin && !FINAL.includes(order.status) && (
              <select
                aria-label={t('delivery.assignTo')}
                className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
                value={order.assignedTo?.id ?? ''}
                disabled={assign.isPending}
                onChange={(e) => assign.mutate({ id: order.id, driverId: e.target.value || null })}
              >
                <option value="">{t('delivery.unassigned')}</option>
                {drivers.data
                  ?.filter((d) => d.isActive || d.id === order.assignedTo?.id)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      🛵 {d.fullName}
                    </option>
                  ))}
              </select>
            )}
            {!isAdmin && order.assignedTo && (
              <p className="text-xs text-slate-500">🛵 {order.assignedTo.fullName}</p>
            )}
            {!FINAL.includes(order.status) && (
              <select
                aria-label={t('employee.changeStatus')}
                className="rounded-lg border border-slate-300 px-2 py-1 text-sm"
                value={order.status}
                disabled={mutation.isPending}
                onChange={(e) =>
                  mutation.mutate({ id: order.id, status: e.target.value as OrderStatus })
                }
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {t(`status.${s}`)}
                  </option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
      {editing && <OrderEditor order={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
