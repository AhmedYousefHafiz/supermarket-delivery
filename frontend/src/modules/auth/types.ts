export type UserRole = 'customer' | 'employee' | 'admin' | 'delivery';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

export interface LoginResult {
  accessToken: string;
  user: AuthUser;
}

/** Landing route for each role; single place to change post-login destinations. */
export const HOME_BY_ROLE: Record<UserRole, string> = {
  customer: '/customer',
  employee: '/employee',
  admin: '/employee',
  delivery: '/delivery',
};
