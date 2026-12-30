import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cartCount, useCartStore } from '../../core/stores/cartStore';
import { useAuthStore } from '../../core/stores/authStore';
import type { UserRole } from '../../modules/auth/types';
import { LanguageSwitcher } from '../components/LanguageSwitcher';

interface NavItem {
  to: string;
  labelKey: string;
  icon: string;
}

const NAV_BY_ROLE: Record<UserRole, NavItem[]> = {
  customer: [
    { to: '/customer', labelKey: 'nav.customerHome', icon: '🏠' },
    { to: '/customer/cart', labelKey: 'nav.basket', icon: '🧺' },
  ],
  delivery: [{ to: '/delivery', labelKey: 'nav.myDeliveries', icon: '🛵' }],
  employee: [{ to: '/employee', labelKey: 'nav.employeeDashboard', icon: '📦' }],
  admin: [
    { to: '/employee', labelKey: 'nav.employeeDashboard', icon: '📦' },
    { to: '/admin', labelKey: 'nav.adminDashboard', icon: '📊' },
    { to: '/admin/shop', labelKey: 'nav.adminNewOrder', icon: '➕' },
    { to: '/admin/customers', labelKey: 'nav.adminCustomers', icon: '👥' },
    { to: '/admin/categories', labelKey: 'nav.adminCategories', icon: '🗂️' },
    { to: '/admin/products', labelKey: 'nav.adminProducts', icon: '🏷️' },
    { to: '/admin/offers', labelKey: 'nav.adminOffers', icon: '🔥' },
    { to: '/admin/delivery', labelKey: 'nav.adminDelivery', icon: '🛵' },
  ],
};

export function AppLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const basketCount = useCartStore((s) => cartCount(s.lines));
  const items = user ? NAV_BY_ROLE[user.role] : [];

  const handleLogout = () => {
    const loginPath = user?.role === 'customer' ? '/customer/login' : '/login';
    logout();
    navigate(loginPath, { replace: true });
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-4 py-2 text-sm font-medium ${
      isActive ? 'bg-brand-100 text-brand-700' : 'text-slate-600 hover:bg-brand-50'
    }`;

  return (
    <div className="min-h-screen pb-16 md:pb-0">
      <header className="sticky top-0 z-10 border-b border-brand-100 bg-white/90 shadow-sm backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <span className="text-lg font-bold text-brand-700">🥛 {t('app.name')}</span>

          <nav aria-label={t('nav.menu')} className="hidden gap-1 md:flex">
            {items.map((item) => (
              <NavLink key={item.to} to={item.to} className={linkClass}>
                {t(item.labelKey)}
                {(item.to === '/customer/cart' || item.to === '/admin/shop') &&
                  basketCount > 0 &&
                  ` (${basketCount})`}
              </NavLink>
            ))}
          </nav>

          <div className="ms-auto flex items-center gap-2">
            {user && (
              <span className="hidden text-sm text-slate-600 sm:inline">
                {user.fullName} · {t(`roles.${user.role}`)}
              </span>
            )}
            <LanguageSwitcher />
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full bg-brand-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-600"
            >
              {t('common.logout')}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label={t('nav.menu')}
        className="fixed inset-x-0 bottom-0 z-10 flex rounded-t-2xl border-t border-brand-100 bg-white/95 shadow-[0_-4px_16px_rgba(35,122,70,0.08)] backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${
                isActive ? 'font-semibold text-brand-700' : 'text-slate-500 hover:text-brand-600'
              }`
            }
          >
            <span aria-hidden>{item.icon}</span>
            {t(item.labelKey)}
            {(item.to === '/customer/cart' || item.to === '/admin/shop') &&
              basketCount > 0 &&
              ` (${basketCount})`}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
