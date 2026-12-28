import { delay } from '../../../shared/types';
import type { Address, AddressInput } from '../api/addressesApi';

const store = new Map<string, Address[]>();

const clean = (input: Partial<AddressInput>): Partial<Address> =>
  Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v ?? undefined]));

export async function listMockAddresses(customerId: string): Promise<Address[]> {
  await delay();
  return store.get(customerId) ?? [];
}

export async function createMockAddress(customerId: string, input: AddressInput): Promise<Address> {
  await delay();
  const current = store.get(customerId) ?? [];
  const makeDefault = current.length === 0 || input.isDefault === true;
  const address = {
    ...clean(input),
    id: `a${Date.now()}`,
    country: 'Egypt',
    isDefault: makeDefault,
  } as Address;
  store.set(customerId, [
    ...current.map((a) => (makeDefault ? { ...a, isDefault: false } : a)),
    address,
  ]);
  return address;
}

export async function updateMockAddress(
  customerId: string,
  addressId: string,
  input: Partial<AddressInput>,
): Promise<Address> {
  await delay();
  const current = store.get(customerId) ?? [];
  const target = current.find((a) => a.id === addressId);
  if (!target) throw new Error('Address not found');
  const updated = { ...target, ...clean(input) } as Address;
  store.set(
    customerId,
    current.map((a) =>
      a.id === addressId ? updated : input.isDefault ? { ...a, isDefault: false } : a,
    ),
  );
  return updated;
}

export async function deleteMockAddress(customerId: string, addressId: string): Promise<void> {
  await delay();
  const remaining = (store.get(customerId) ?? []).filter((a) => a.id !== addressId);
  if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
    remaining[remaining.length - 1] = { ...remaining[remaining.length - 1]!, isDefault: true };
  }
  store.set(customerId, remaining);
}
