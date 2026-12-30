import { httpClient, unwrap } from '../../../core/api/httpClient';
import type { StaffOrder } from '../../employee/api/ordersApi';

export interface OrderLineInput {
  productId: string;
  quantity: number;
}

export interface OrderAddressInput {
  addressId?: string;
  addressText?: string;
  location?: { lat: number; lng: number };
}

export function createOrderForCustomer(
  input: { customerId: string; items: OrderLineInput[] } & OrderAddressInput,
): Promise<StaffOrder> {
  return unwrap<StaffOrder>(httpClient.post('/orders/staff', input));
}

export function editOrder(
  id: string,
  input: { items?: OrderLineInput[] } & OrderAddressInput,
): Promise<StaffOrder> {
  return unwrap<StaffOrder>(httpClient.patch(`/orders/${id}`, input));
}
