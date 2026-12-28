import { delay } from '../../../shared/types';
import { employeeOrdersMock } from '../mock/employeeMock';
import type { QueueOrder } from '../mock/employeeMock';

/** Phase 1: backed by sample data. Replace with an httpClient call when the orders API exists. */
export async function fetchOrderQueue(): Promise<QueueOrder[]> {
  await delay();
  return employeeOrdersMock;
}
