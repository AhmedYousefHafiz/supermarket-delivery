import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import { createMockCustomer, searchMockCustomers, updateMockCustomer } from '../mock/customersMock';

export type CustomerStatus = 'active' | 'inactive' | 'blocked';

export interface Customer {
  id: string;
  code: string;
  fullName: string;
  mobile: string;
  alternativeMobile?: string;
  email?: string;
  status: CustomerStatus;
}

export interface CustomerPage {
  items: Customer[];
  total: number;
  totalPages: number;
}

export interface CustomerInput {
  fullName: string;
  mobile: string;
  email?: string;
  alternativeMobile?: string;
}

export interface CustomerUpdate {
  fullName?: string;
  mobile?: string;
  email?: string | null;
  alternativeMobile?: string | null;
  status?: CustomerStatus;
}

export const CUSTOMERS_PAGE_SIZE = 10;

export async function searchCustomers(q: string, page: number): Promise<CustomerPage> {
  if (env.useMocks) return searchMockCustomers(q, page, CUSTOMERS_PAGE_SIZE);
  const { data } = await httpClient.get<{
    data: Customer[];
    meta: { total: number; totalPages: number };
  }>('/customers/search', { params: { q: q || undefined, page, limit: CUSTOMERS_PAGE_SIZE } });
  return { items: data.data, total: data.meta.total, totalPages: data.meta.totalPages };
}

export function createCustomer(input: CustomerInput): Promise<Customer> {
  if (env.useMocks) return createMockCustomer(input);
  return unwrap<Customer>(httpClient.post('/customers', input));
}

export function updateCustomer(id: string, input: CustomerUpdate): Promise<Customer> {
  if (env.useMocks) return updateMockCustomer(id, input);
  return unwrap<Customer>(httpClient.patch(`/customers/${id}`, input));
}
