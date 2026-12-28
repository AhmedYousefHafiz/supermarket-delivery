import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../core/stores/authStore';
import { HOME_BY_ROLE } from '../../modules/auth/types';
import type { UserRole } from '../../modules/auth/types';

interface Props {
  roles: UserRole[];
  children: ReactNode;
}

/** Client-side guard for UX only; the backend remains the authority on authorization. */
export function ProtectedRoute({ roles, children }: Props) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();

  if (!user) {
    const loginPath = roles.includes('customer') ? '/customer/login' : '/login';
    return <Navigate to={loginPath} replace state={{ from: location.pathname }} />;
  }
  if (!roles.includes(user.role)) return <Navigate to={HOME_BY_ROLE[user.role]} replace />;
  return <>{children}</>;
}
