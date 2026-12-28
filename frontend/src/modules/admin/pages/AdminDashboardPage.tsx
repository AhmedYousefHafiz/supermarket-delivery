import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { pick } from '../../../core/i18n/languages';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency, formatNumber } from '../../../shared/format';
import { QueryState, SampleDataNotice } from '../../../shared/components/QueryState';
import { StatCard } from '../../../shared/components/StatCard';
import { OrderList } from '../../employee/pages/OrderList';
import { fetchAdminOverview } from '../api/adminApi';

export function AdminDashboardPage() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: fetchAdminOverview,
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('admin.title')}</h1>
      <SampleDataNotice />
      <QueryState isLoading={isLoading} isError={isError}>
        {data && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label={t('admin.ordersToday')}
                value={formatNumber(data.kpis.ordersToday, language)}
              />
              <StatCard
                label={t('admin.revenueToday')}
                value={formatCurrency(data.kpis.revenueToday, language)}
              />
              <StatCard
                label={t('admin.activeDrivers')}
                value={formatNumber(data.kpis.activeDrivers, language)}
              />
              <StatCard
                label={t('admin.avgDelivery')}
                value={t('common.minutes', { count: data.kpis.avgDeliveryMinutes })}
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <h2 className="mb-4 font-semibold">{t('admin.weeklyOrders')}</h2>
                <ul className="flex h-40 items-end gap-2">
                  {data.weeklyOrders.map((point) => {
                    const max = Math.max(...data.weeklyOrders.map((p) => p.orders));
                    return (
                      <li key={point.day} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-xs text-slate-500">
                          {formatNumber(point.orders, language)}
                        </span>
                        <div
                          className="w-full rounded-t bg-brand-500"
                          style={{ height: `${(point.orders / max) * 100}%` }}
                        />
                        <span className="text-xs">{t(`admin.days.${point.day}`)}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold">{t('admin.lowStock')}</h2>
                <ul className="space-y-2">
                  {data.lowStock.map((item) => (
                    <li key={item.id} className="flex justify-between text-sm">
                      <span>{pick(item.name, language)}</span>
                      <span className="font-semibold text-red-600">
                        {t('admin.left', { count: item.remaining })}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section>
              <h2 className="mb-3 font-semibold">{t('admin.recentOrders')}</h2>
              <OrderList orders={data.recentOrders} />
            </section>
          </>
        )}
      </QueryState>
    </div>
  );
}
