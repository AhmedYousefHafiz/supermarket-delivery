import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { env } from '../../../core/config/env';
import { pick } from '../../../core/i18n/languages';
import { useAuthStore } from '../../../core/stores/authStore';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { QueryState, SampleDataNotice } from '../../../shared/components/QueryState';
import { OrderTracker } from '../../../shared/components/OrderTracker';
import { StatusBadge } from '../../../shared/components/StatusBadge';
import { fetchCustomerHome } from '../api/customerApi';
import { useShopBase } from '../useShopBase';
import { BestOffers } from '../components/BestOffers';
import { ProductCard } from '../components/ProductCard';

export function CustomerHomePage() {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const user = useAuthStore((s) => s.user);
  const { base, staff } = useShopBase();
  const { data, isLoading, isError } = useQuery({
    queryKey: ['customer', 'home', staff],
    queryFn: () => fetchCustomerHome(!staff),
  });

  return (
    <div className="space-y-6">
      <div>
        {!staff && (
          <h1 className="text-2xl font-bold">
            {t('customer.greeting', { name: user?.fullName ?? '' })}
          </h1>
        )}
        <input
          type="search"
          placeholder={t('customer.searchPlaceholder')}
          aria-label={t('customer.searchPlaceholder')}
          className="mt-3 w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
      </div>
      {env.useMocks && <SampleDataNotice />}

      {!env.useMocks && <BestOffers />}

      <QueryState isLoading={isLoading} isError={isError}>
        {data && (
          <>
            {data.activeOrder && (
              <section className="space-y-4 rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold">{t('customer.activeOrder')}</h2>
                  <StatusBadge status={data.activeOrder.status} />
                </div>
                <OrderTracker status={data.activeOrder.status} />
                <p className="mt-1 text-sm text-slate-500">
                  {t('customer.orderNumber', { id: data.activeOrder.id })}
                  {data.activeOrder.itemsCount !== undefined &&
                    ` · ${t('common.items', { count: data.activeOrder.itemsCount })}`}
                  {data.activeOrder.total !== undefined &&
                    ` · ${formatCurrency(data.activeOrder.total, language)}`}
                </p>
                {data.activeOrder.itemsText && (
                  <p className="mt-1 whitespace-pre-line text-sm text-slate-700">
                    {data.activeOrder.itemsText}
                  </p>
                )}
                {data.activeOrder.etaMinutes !== undefined && (
                  <p className="mt-2 text-lg font-bold text-brand-700">
                    {t('customer.eta', {
                      minutes: t('common.minutes', { count: data.activeOrder.etaMinutes }),
                    })}
                  </p>
                )}
              </section>
            )}

            <section>
              <h2 className="mb-3 text-lg font-semibold">{t('customer.categories')}</h2>
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {data.categories.map((category) => (
                  <li key={category.id}>
                    <Link
                      to={`${base}/category/${category.id}`}
                      className="flex h-full flex-col items-center gap-1 rounded-2xl border border-brand-100 bg-white p-3 text-center text-sm shadow-sm hover:-translate-y-0.5 hover:border-brand-500 hover:bg-brand-50 hover:shadow-md"
                    >
                      <span className="text-2xl" aria-hidden>
                        {category.icon}
                      </span>
                      {pick(category.name, language)}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            {data.featured.length > 0 && (
              <section>
                <h2 className="mb-3 text-lg font-semibold">{t('customer.featured')}</h2>
                <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
                  {data.featured.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
