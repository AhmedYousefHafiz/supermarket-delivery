import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import {
  createMockAddress,
  deleteMockAddress,
  listMockAddresses,
  updateMockAddress,
} from '../mock/addressesMock';

export interface Address {
  id: string;
  label?: string;
  country: string;
  city: string;
  area: string;
  street: string;
  building?: string;
  floor?: string;
  apartment?: string;
  landmark?: string;
  location?: { type: 'Point'; coordinates: [number, number] };
  isDefault: boolean;
}

export interface AddressInput {
  label?: string | null;
  city: string;
  area: string;
  street: string;
  building?: string | null;
  floor?: string | null;
  apartment?: string | null;
  landmark?: string | null;
  location?: { type: 'Point'; coordinates: [number, number] } | null;
  isDefault?: boolean;
}

export function listAddresses(customerId: string): Promise<Address[]> {
  if (env.useMocks) return listMockAddresses(customerId);
  return unwrap<Address[]>(httpClient.get(`/customers/${customerId}/addresses`));
}

export function createAddress(customerId: string, input: AddressInput): Promise<Address> {
  if (env.useMocks) return createMockAddress(customerId, input);
  return unwrap<Address>(httpClient.post(`/customers/${customerId}/addresses`, input));
}

export function updateAddress(
  customerId: string,
  addressId: string,
  input: Partial<AddressInput>,
): Promise<Address> {
  if (env.useMocks) return updateMockAddress(customerId, addressId, input);
  return unwrap<Address>(httpClient.patch(`/addresses/${addressId}`, input));
}

export async function deleteAddress(customerId: string, addressId: string): Promise<void> {
  if (env.useMocks) return deleteMockAddress(customerId, addressId);
  await httpClient.delete(`/addresses/${addressId}`);
}
