import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import { delay } from '../../../shared/types';
import type { StaffOrder } from '../../employee/api/ordersApi';
import { adminOverviewMock } from '../mock/adminMock';
import type { AdminOverview } from '../mock/adminMock';

export async function fetchAdminOverview(): Promise<AdminOverview> {
  if (env.useMocks) {
    await delay();
    return adminOverviewMock;
  }
  return unwrap<AdminOverview>(httpClient.get('/orders/overview'));
}

export type { StaffOrder };
