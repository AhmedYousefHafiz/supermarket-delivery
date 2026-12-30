import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { env } from '../../../core/config/env';
import { useAuthStore } from '../../../core/stores/authStore';
import { QueryState, SampleDataNotice } from '../../../shared/components/QueryState';
import { fetchOrderQueue } from '../api/employeeApi';
import { fetchOrders } from '../api/ordersApi';
import { OrderList } from './OrderList';
import { StaffOrderList } from './StaffOrderList';

export function EmployeeDashboardPage() {
  const { t } = useTranslation();
  const mock = useQuery({
    queryKey: ['employee', 'queue'],
    queryFn: fetchOrderQueue,
    enabled: env.useMocks,
  });
  const real = useQuery({
    queryKey: ['employee', 'orders'],
    queryFn: () => fetchOrders(),
    enabled: !env.useMocks,
    refetchInterval: 15_000,
  });
  const isAdmin = useAuthStore((s) => s.user?.role === 'admin');
  const active = env.useMocks ? mock : real;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{t('employee.title')}</h1>
          <p className="text-slate-500">{t('employee.subtitle')}</p>
        </div>
        {isAdmin && !env.useMocks && (
          <Link
            to="/admin/shop"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            + {t('orderEditor.newOrder')}
          </Link>
        )}
      </div>
      {env.useMocks && <SampleDataNotice />}
      <QueryState isLoading={active.isLoading} isError={active.isError}>
        {env.useMocks
          ? mock.data && <OrderList orders={mock.data} />
          : real.data && <StaffOrderList orders={real.data} />}
      </QueryState>
    </div>
  );
}
