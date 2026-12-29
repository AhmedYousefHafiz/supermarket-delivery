import type { QueueOrder } from '../mock/employeeMock';
import { useTranslation } from 'react-i18next';
import { pick } from '../../../core/i18n/languages';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { StatusBadge } from '../../../shared/components/StatusBadge';

/** Shared by the employee queue and the admin "recent orders" panel. */
export function OrderList({ orders }: { orders: QueueOrder[] }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  return (
    <ul className="space-y-3">
      {orders.map((order) => (
        <li
          key={order.id}
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
        >
          <div>
            <p className="font-semibold">
              {order.id} · {order.customerName}
            </p>
            <p className="text-sm text-slate-500">
              {t('employee.area')}: {pick(order.area, language)} ·{' '}
              {t('common.items', { count: order.itemsCount })} ·{' '}
              {t('employee.waiting', { count: order.minutesAgo })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-semibold">{formatCurrency(order.total, language)}</span>
            <StatusBadge status={order.status} />
          </div>
        </li>
      ))}
    </ul>
  );
}
