import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency, formatNumber } from '../../../shared/format';
import { env } from '../../../core/config/env';
import { QueryState, SampleDataNotice } from '../../../shared/components/QueryState';
import { StatCard } from '../../../shared/components/StatCard';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { fetchAdminOverview } from '../api/adminApi';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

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
      {env.useMocks && <SampleDataNotice />}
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
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-2">
                <h2 className="mb-4 font-semibold">{t('admin.weeklyOrders')}</h2>
                <ul className="flex h-40 items-end gap-2">
                  {data.weeklyOrders.map((point) => {
                    const max = Math.max(...data.weeklyOrders.map((p) => p.orders));
                    return (
                      <li key={point.date} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-xs text-slate-500">
                          {formatNumber(point.orders, language)}
                        </span>
                        <div
                          className="w-full rounded-t bg-brand-500"
                          style={{
                            height: `${max > 0 ? Math.max((point.orders / max) * 100, 2) : 2}%`,
                          }}
                        />
                        <span className="text-xs">
                          {t(
                            `admin.days.${DAY_KEYS[new Date(`${point.date}T00:00:00Z`).getUTCDay()]}`,
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold">{t('admin.lowStock')}</h2>
                <ul className="space-y-2">
                  {data.lowStock.length === 0 && (
                    <li className="text-sm text-slate-500">{t('admin.noLowStock')}</li>
                  )}
                  {data.lowStock.map((item) => (
                    <li key={item.id} className="flex justify-between text-sm">
                      <span>{language === 'ar' ? item.nameAr : (item.nameEn ?? item.nameAr)}</span>
                      <span className="font-semibold text-red-600">
                        {t('admin.left', { count: item.remaining })}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h2 className="mb-3 font-semibold">{t('admin.driversToday')}</h2>
              {data.driversToday.length === 0 ? (
                <p className="text-sm text-slate-500">{t('admin.noDrivers')}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="py-1 text-start font-medium">{t('admin.driver')}</th>
                      <th className="py-1 text-end font-medium">{t('admin.driverOrders')}</th>
                      <th className="py-1 text-end font-medium">{t('admin.driverDelivered')}</th>
                      <th className="py-1 text-end font-medium">{t('admin.driverActive')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.driversToday.map((d) => (
                      <tr key={d.id} className="border-t border-slate-100">
                        <td className="py-1.5">🛵 {d.fullName}</td>
                        <td className="py-1.5 text-end font-semibold">{d.orders}</td>
                        <td className="py-1.5 text-end text-green-700">{d.delivered}</td>
                        <td className="py-1.5 text-end text-amber-700">{d.active}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            <section>
              <h2 className="mb-3 font-semibold">{t('admin.recentOrders')}</h2>
              {data.recentOrders.length === 0 ? (
                <p className="py-6 text-center text-slate-500">{t('employee.empty')}</p>
              ) : (
                <ul className="space-y-2">
                  {data.recentOrders.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-sm shadow-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold">
                          {o.code} · {o.customer.fullName ?? ''}
                        </p>
                        <p className="truncate text-slate-500">{o.itemsText}</p>
                      </div>
                      <StatusBadge status={o.status} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </QueryState>
    </div>
  );
}
