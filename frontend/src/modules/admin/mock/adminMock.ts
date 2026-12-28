import type { Localized } from '../../../core/i18n/languages';
import type { QueueOrder } from '../../employee/mock/employeeMock';
import { employeeOrdersMock } from '../../employee/mock/employeeMock';

export interface AdminOverview {
  kpis: {
    ordersToday: number;
    revenueToday: number;
    activeDrivers: number;
    avgDeliveryMinutes: number;
  };
  weeklyOrders: { day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'; orders: number }[];
  lowStock: { id: string; name: Localized; remaining: number }[];
  recentOrders: QueueOrder[];
}

export const adminOverviewMock: AdminOverview = {
  kpis: { ordersToday: 248, revenueToday: 58230, activeDrivers: 14, avgDeliveryMinutes: 32 },
  weeklyOrders: [
    { day: 'sat', orders: 212 },
    { day: 'sun', orders: 198 },
    { day: 'mon', orders: 176 },
    { day: 'tue', orders: 189 },
    { day: 'wed', orders: 231 },
    { day: 'thu', orders: 264 },
    { day: 'fri', orders: 248 },
  ],
  lowStock: [
    { id: 's1', name: { en: 'Full-fat Milk', ar: 'لبن كامل الدسم' }, remaining: 12 },
    { id: 's2', name: { en: 'Baladi Bread', ar: 'عيش بلدي' }, remaining: 20 },
    { id: 's3', name: { en: 'Eggs (30)', ar: 'بيض (30)' }, remaining: 7 },
  ],
  recentOrders: employeeOrdersMock.slice(0, 4),
};
