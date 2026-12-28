import { delay } from '../../../shared/types';
import { adminOverviewMock } from '../mock/adminMock';
import type { AdminOverview } from '../mock/adminMock';

/** Phase 1: backed by sample data. Replace with an httpClient call when reporting endpoints exist. */
export async function fetchAdminOverview(): Promise<AdminOverview> {
  await delay();
  return adminOverviewMock;
}
