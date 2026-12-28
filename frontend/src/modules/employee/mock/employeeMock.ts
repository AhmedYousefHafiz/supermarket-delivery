import type { Localized } from '../../../core/i18n/languages';
import type { OrderStatus } from '../../../shared/types';

export interface QueueOrder {
  id: string;
  customerName: string;
  area: Localized;
  itemsCount: number;
  total: number;
  status: OrderStatus;
  minutesAgo: number;
}

export const employeeOrdersMock: QueueOrder[] = [
  {
    id: 'SD-10488',
    customerName: 'Mona Hassan',
    area: { en: 'Nasr City', ar: 'مدينة نصر' },
    itemsCount: 7,
    total: 486.5,
    status: 'pending',
    minutesAgo: 2,
  },
  {
    id: 'SD-10487',
    customerName: 'Ahmed Samir',
    area: { en: 'Maadi', ar: 'المعادي' },
    itemsCount: 12,
    total: 910,
    status: 'pending',
    minutesAgo: 6,
  },
  {
    id: 'SD-10485',
    customerName: 'Nour Adel',
    area: { en: 'Heliopolis', ar: 'مصر الجديدة' },
    itemsCount: 4,
    total: 212.75,
    status: 'preparing',
    minutesAgo: 11,
  },
  {
    id: 'SD-10483',
    customerName: 'Youssef Ali',
    area: { en: 'Zamalek', ar: 'الزمالك' },
    itemsCount: 9,
    total: 655,
    status: 'preparing',
    minutesAgo: 17,
  },
  {
    id: 'SD-10480',
    customerName: 'Salma Fathy',
    area: { en: '6th of October', ar: 'السادس من أكتوبر' },
    itemsCount: 3,
    total: 148.25,
    status: 'out_for_delivery',
    minutesAgo: 29,
  },
];
