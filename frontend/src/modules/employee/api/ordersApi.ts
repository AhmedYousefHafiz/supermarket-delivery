import { httpClient, unwrap } from '../../../core/api/httpClient';
import type { OrderStatus } from '../../../shared/types';

export interface StaffOrder {
  id: string;
  code: string;
  status: OrderStatus;
  source: 'whatsapp' | 'staff' | 'app';
  itemsText: string;
  address: { text: string; location?: { type: 'Point'; coordinates: [number, number] } };
  items?: { productId: string; nameAr: string; unit?: string; price: number; quantity: number }[];
  assignedTo?: { id: string; fullName?: string } | null;
  customer: { id: string; fullName?: string; mobile?: string };
  statusHistory?: { status: OrderStatus; at: string }[];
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

export function assignOrder(id: string, deliveryUserId: string | null): Promise<StaffOrder> {
  return unwrap<StaffOrder>(httpClient.patch(`/orders/${id}/assignment`, { deliveryUserId }));
}
