import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import { delay } from '../../../shared/types';

export interface DeliveryPerson {
  id: string;
  fullName: string;
  email: string;
  mobile?: string;
  isActive: boolean;
}

export interface DeliveryPersonInput {
  fullName: string;
  email: string;
  mobile?: string;
  password: string;
}

const mockDrivers: DeliveryPerson[] = [
  { id: 'd1', fullName: 'Omar Khaled', email: 'omar@example.com', isActive: true },
];

export async function listDeliveryPeople(): Promise<DeliveryPerson[]> {
  if (env.useMocks) {
    await delay();
    return [...mockDrivers];
  }
  return unwrap<DeliveryPerson[]>(
    httpClient.get('/users', { params: { role: 'delivery', limit: 100 } }),
  );
}

export async function createDeliveryPerson(input: DeliveryPersonInput): Promise<DeliveryPerson> {
  if (env.useMocks) {
    await delay();
    const created = { id: `d${mockDrivers.length + 1}`, ...input, isActive: true };
    mockDrivers.push(created);
    return created;
  }
  // Staff accounts must belong to a branch; delivery people join the first one.
  const branches = await unwrap<{ id: string }[]>(
    httpClient.get('/branches', { params: { limit: 1 } }),
  );
  return unwrap<DeliveryPerson>(
    httpClient.post('/users', {
      ...input,
      mobile: input.mobile || undefined,
      role: 'delivery',
      branchIds: branches[0] ? [branches[0].id] : [],
    }),
  );
}

export async function setDeliveryPersonActive(id: string, isActive: boolean): Promise<void> {
  if (env.useMocks) {
    await delay();
    const found = mockDrivers.find((d) => d.id === id);
    if (found) found.isActive = isActive;
    return;
  }
  await unwrap(httpClient.patch(`/users/${id}/status`, { isActive }));
}
