import type { Localized } from '../../../core/i18n/languages';
import type { OrderStatus } from '../../../shared/types';

export interface Category {
  id: string;
  icon: string;
  name: Localized;
}

export interface Product {
  id: string;
  icon: string;
  name: Localized;
  price: number;
  /** Price before the offer; a value above `price` marks the product as on offer. */
  compareAtPrice?: number;
  /** ISO time the offer ends (live catalogue only). */
  offerEndsAt?: string;
  unit: 'kg' | 'piece' | 'pack' | 'litre';
  /** Free-text unit from the live catalogue (e.g. "1 L"); takes precedence over `unit`. */
  unitLabel?: string;
  /** Live catalogue only; 0 means sold out. */
  stock?: number;
  imageUrl?: string;
}

export interface ActiveOrder {
  id: string;
  status: OrderStatus;
  etaMinutes?: number;
  itemsCount?: number;
  total?: number;
  /** Free-text items of a live (WhatsApp/staff) order. */
  itemsText?: string;
}

export interface CustomerHomeData {
  categories: Category[];
  featured: Product[];
  activeOrder: ActiveOrder | null;
}

export const customerHomeMock: CustomerHomeData = {
  categories: [
    { id: 'c1', icon: '🥦', name: { en: 'Fruits & Vegetables', ar: 'خضروات وفواكه' } },
    { id: 'c2', icon: '🥛', name: { en: 'Dairy & Eggs', ar: 'ألبان وبيض' } },
    { id: 'c3', icon: '🥖', name: { en: 'Bakery', ar: 'مخبوزات' } },
    { id: 'c4', icon: '🥤', name: { en: 'Beverages', ar: 'مشروبات' } },
    { id: 'c5', icon: '🍗', name: { en: 'Meat & Poultry', ar: 'لحوم ودواجن' } },
    { id: 'c6', icon: '🧼', name: { en: 'Household', ar: 'منزلية' } },
  ],
  featured: [
    {
      id: 'p1',
      icon: '🍅',
      name: { en: 'Fresh Tomatoes', ar: 'طماطم طازجة' },
      price: 24.5,
      unit: 'kg',
    },
    { id: 'p2', icon: '🍌', name: { en: 'Bananas', ar: 'موز' }, price: 38, unit: 'kg' },
    {
      id: 'p3',
      icon: '🥛',
      name: { en: 'Full-fat Milk', ar: 'لبن كامل الدسم' },
      price: 52,
      unit: 'litre',
    },
    { id: 'p4', icon: '🍞', name: { en: 'Baladi Bread', ar: 'عيش بلدي' }, price: 15, unit: 'pack' },
    { id: 'p5', icon: '🥚', name: { en: 'Eggs (30)', ar: 'بيض (30)' }, price: 135, unit: 'pack' },
    { id: 'p6', icon: '🍎', name: { en: 'Red Apples', ar: 'تفاح أحمر' }, price: 60, unit: 'kg' },
  ],
  activeOrder: {
    id: 'SD-10482',
    status: 'out_for_delivery',
    etaMinutes: 18,
    itemsCount: 7,
    total: 486.5,
  },
};
