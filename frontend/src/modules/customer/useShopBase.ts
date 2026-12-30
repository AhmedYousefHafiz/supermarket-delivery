import { useLocation } from 'react-router-dom';

/** Admins reuse the customer shopping screens under /admin/shop to order on a customer's behalf. */
export function useShopBase(): { base: string; staff: boolean } {
  const staff = useLocation().pathname.startsWith('/admin/shop');
  return { base: staff ? '/admin/shop' : '/customer', staff };
}
