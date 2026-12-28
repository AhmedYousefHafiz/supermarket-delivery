import { httpClient, unwrap } from '../../../core/api/httpClient';
import type { OrderStatus } from '../../../shared/types';

export interface StaffOrder {
  id: string;
  code: string;
  status: OrderStatus;
  source: 'whatsapp' | 'staff';
  itemsText: string;
  address: { text: string };
  customer: { id: string; fullName?: string; mobile?: string };
  createdAt: string;
}

export async function fetchOrders(status?: OrderStatus): Promise<StaffOrder[]> {
  const { data } = await httpClient.get<{ data: StaffOrder[] }>('/orders', {
    params: { status, limit: 50 },
  });
  return data.data;
}

export function updateOrderStatus(id: string, status: OrderStatus): Promise<StaffOrder> {
  return unwrap<StaffOrder>(httpClient.patch(`/orders/${id}/status`, { status }));
}
