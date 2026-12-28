import { useTranslation } from 'react-i18next';
import type { OrderStatus } from '../types';

const STYLES: Record<OrderStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  preparing: 'bg-blue-100 text-blue-800',
  out_for_delivery: 'bg-violet-100 text-violet-800',
  delivered: 'bg-brand-100 text-brand-700',
  cancelled: 'bg-red-100 text-red-800',
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useTranslation();
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STYLES[status]}`}>
      {t(`status.${status}`)}
    </span>
  );
}
