import { Navigate, createBrowserRouter } from 'react-router-dom';
import type { RouteObject } from 'react-router-dom';
import { useAuthStore } from '../core/stores/authStore';
import { AdminDashboardPage } from '../modules/admin/pages/AdminDashboardPage';
import { CatalogOffersPage } from '../modules/admin/pages/CatalogOffersPage';
import { StaffShopLayout } from '../modules/admin/pages/StaffShopLayout';
import { CustomersPage } from '../modules/admin/pages/CustomersPage';
import { CustomerLoginPage } from '../modules/auth/pages/CustomerLoginPage';
import { LoginPage } from '../modules/auth/pages/LoginPage';
import { HOME_BY_ROLE } from '../modules/auth/types';
import { CatalogCategoriesPage } from '../modules/admin/pages/CatalogCategoriesPage';
import { CatalogProductsPage } from '../modules/admin/pages/CatalogProductsPage';
import { CartPage } from '../modules/customer/pages/CartPage';
import { CategoryProductsPage } from '../modules/customer/pages/CategoryProductsPage';
import { CustomerHomePage } from '../modules/customer/pages/CustomerHomePage';
import { AdminDeliveryPage } from '../modules/admin/pages/AdminDeliveryPage';
import { DeliveryOrdersPage } from '../modules/delivery/pages/DeliveryOrdersPage';
import { EmployeeDashboardPage } from '../modules/employee/pages/EmployeeDashboardPage';
import { ProtectedRoute } from '../shared/components/ProtectedRoute';
import { AppLayout } from '../shared/layouts/AppLayout';
import { AuthLayout } from '../shared/layouts/AuthLayout';

function RootRedirect() {
  const user = useAuthStore((s) => s.user);
  return <Navigate to={user ? HOME_BY_ROLE[user.role] : '/customer/login'} replace />;
}

export const routes: RouteObject[] = [
  { path: '/', element: <RootRedirect /> },
  {
    element: <AuthLayout />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/customer/login', element: <CustomerLoginPage /> },
      { path: '/login/customer', element: <Navigate to="/customer/login" replace /> },
    ],
  },
  {
    element: (
      <ProtectedRoute roles={['customer']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { path: '/customer', element: <CustomerHomePage /> },
      { path: '/customer/category/:categoryId', element: <CategoryProductsPage /> },
      { path: '/customer/cart', element: <CartPage /> },
    ],
  },
  {
    element: (
      <ProtectedRoute roles={['delivery']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [{ path: '/delivery', element: <DeliveryOrdersPage /> }],
  },
  {
    element: (
      <ProtectedRoute roles={['employee', 'admin']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [{ path: '/employee', element: <EmployeeDashboardPage /> }],
  },
  {
    element: (
      <ProtectedRoute roles={['admin']}>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { path: '/admin', element: <AdminDashboardPage /> },
      { path: '/admin/customers', element: <CustomersPage /> },
      { path: '/admin/categories', element: <CatalogCategoriesPage /> },
      { path: '/admin/products', element: <CatalogProductsPage /> },
      { path: '/admin/offers', element: <CatalogOffersPage /> },
      { path: '/admin/delivery', element: <AdminDeliveryPage /> },
      {
        element: <StaffShopLayout />,
        children: [
          { path: '/admin/shop', element: <CustomerHomePage /> },
          { path: '/admin/shop/category/:categoryId', element: <CategoryProductsPage /> },
          { path: '/admin/shop/cart', element: <CartPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <RootRedirect /> },
];

export const router = createBrowserRouter(routes);
