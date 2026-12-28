import type { StaffOrder } from '../../employee/api/ordersApi';

export interface AdminOverview {
  kpis: {
    ordersToday: number;
    revenueToday: number;
    activeDrivers: number;
    avgDeliveryMinutes: number;
  };
  /** `date` is YYYY-MM-DD in the store's timezone. */
  weeklyOrders: { date: string; orders: number }[];
  driversToday: {
    id: string;
    fullName: string;
    orders: number;
    delivered: number;
    active: number;
  }[];
  lowStock: { id: string; nameAr: string; nameEn?: string; remaining: number }[];
  recentOrders: StaffOrder[];
}

export const adminOverviewMock: AdminOverview = {
  kpis: { ordersToday: 248, revenueToday: 58230, activeDrivers: 14, avgDeliveryMinutes: 32 },
  weeklyOrders: [212, 198, 176, 189, 231, 264, 248].map((orders, i) => ({
    date: new Date(Date.UTC(2026, 0, 3 + i)).toISOString().slice(0, 10),
    orders,
  })),
  driversToday: [
    { id: 'd1', fullName: 'Omar Khaled', orders: 9, delivered: 6, active: 3 },
    { id: 'd2', fullName: 'Karim Adel', orders: 7, delivered: 7, active: 0 },
  ],
  lowStock: [
    { id: 's1', nameAr: 'لبن كامل الدسم', nameEn: 'Full-fat Milk', remaining: 12 },
    { id: 's2', nameAr: 'عيش بلدي', nameEn: 'Baladi Bread', remaining: 20 },
    { id: 's3', nameAr: 'بيض (30)', nameEn: 'Eggs (30)', remaining: 7 },
  ],
  recentOrders: [
    {
      id: 'o1',
      code: 'ORD-DEMO01',
      status: 'pending',
      source: 'app',
      itemsText: '2 × Milk',
      address: { text: 'Nasr City' },
      customer: { id: 'c1', fullName: 'Mona Hassan', mobile: '+201012345678' },
      createdAt: new Date().toISOString(),
    },
  ],
};
