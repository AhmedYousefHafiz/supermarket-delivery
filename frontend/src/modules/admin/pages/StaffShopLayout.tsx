import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cartCount, cartTotal, useCartStore } from '../../../core/stores/cartStore';
import { useUiStore } from '../../../core/stores/uiStore';
import { formatCurrency } from '../../../shared/format';
import { useStaffOrderStore } from '../../../core/stores/staffOrderStore';
import { searchCustomers } from '../api/customersApi';

/** Step 1 for admins: choose the customer, then reuse the customer shopping screens. */
export function StaffShopLayout() {
  const { t } = useTranslation();
  const { customer, setCustomer } = useStaffOrderStore();
  const [query, setQuery] = useState('');
  const language = useUiStore((s) => s.language);
  const lines = useCartStore((s) => s.lines);
  const onCart = useLocation().pathname.endsWith('/cart');
  const results = useQuery({
    queryKey: ['staff-shop', 'customers', query],
    queryFn: () => searchCustomers(query, 1),
    enabled: !customer,
  });

  if (!customer) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t('orderEditor.newTitle')}</h1>
        <p className="text-slate-500">{t('orderEditor.pickCustomer')}</p>
        <input
          type="search"
          autoFocus
          placeholder={t('orderEditor.searchCustomer')}
          aria-label={t('orderEditor.searchCustomer')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {results.data?.items
            .filter((c) => c.status === 'active')
            .map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setCustomer({ id: c.id, fullName: c.fullName, mobile: c.mobile })}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-brand-50"
                >
                  <span className="font-medium">{c.fullName}</span>
                  <span dir="ltr" className="text-sm text-slate-500">
                    {c.mobile}
                  </span>
                </button>
              </li>
            ))}
        </ul>
        {results.data && results.data.items.length === 0 && (
          <p className="py-6 text-center text-slate-500">{t('customers.empty')}</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-brand-50 px-4 py-2 text-sm">
        <span>
          {t('orderEditor.orderingFor')} <strong>{customer.fullName}</strong>{' '}
          <span dir="ltr" className="text-slate-500">
            {customer.mobile}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setCustomer(null)}
          className="font-medium text-brand-700 underline"
        >
          {t('orderEditor.change')}
        </button>
      </p>
      <Outlet />
      {lines.length > 0 && !onCart && (
        <Link
          to="/admin/shop/cart"
          className="fixed inset-x-4 bottom-20 z-20 mx-auto flex max-w-md items-center justify-between rounded-2xl bg-brand-600 px-5 py-3 font-semibold text-white shadow-lg hover:bg-brand-700 md:bottom-6"
        >
          <span>
            🧺 {t('orderEditor.viewBasket')} ({cartCount(lines)})
          </span>
          <span>{formatCurrency(cartTotal(lines), language)}</span>
        </Link>
      )}
    </div>
  );
}
