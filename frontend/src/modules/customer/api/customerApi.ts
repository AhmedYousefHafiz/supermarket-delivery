import { env } from '../../../core/config/env';
import { httpClient } from '../../../core/api/httpClient';
import { delay } from '../../../shared/types';
import type { OrderStatus } from '../../../shared/types';
import { customerHomeMock } from '../mock/customerMock';
import type { Category, CustomerHomeData, Product } from '../mock/customerMock';

interface ApiCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
}

interface ApiProduct {
  id: string;
  nameAr: string;
  nameEn?: string;
  price: number;
  compareAtPrice?: number;
  offerEndsAt?: string;
  unit?: string;
  stock?: number;
  imageUrl?: string;
}

interface ApiOrder {
  code: string;
  status: OrderStatus;
  itemsText: string;
}

const CATEGORY_ICONS: Record<string, string> = {
  'legumes-spices': '🫘',
  'cheese-dairy': '🧀',
  detergents: '🧼',
  frozen: '🧊',
  'juices-drinks': '🥤',
  bread: '🥖',
  'sweets-biscuits': '🍪',
  'frozen-meals': '🍱',
  'canned-food': '🥫',
  chips: '🥔',
};

const toProduct = (p: ApiProduct): Product => ({
  id: p.id,
  icon: '🛒',
  name: { en: p.nameEn ?? p.nameAr, ar: p.nameAr },
  price: p.price,
  compareAtPrice: p.compareAtPrice,
  offerEndsAt: p.offerEndsAt,
  unit: 'piece',
  unitLabel: p.unit,
  stock: p.stock,
  imageUrl: p.imageUrl,
});

const toCategory = (c: ApiCategory): Category => ({
  id: c.id,
  icon: CATEGORY_ICONS[c.slug] ?? '🛒',
  name: { en: c.nameEn, ar: c.nameAr },
});

const FINAL_STATUSES: OrderStatus[] = ['delivered', 'cancelled'];

export async function fetchCustomerHome(includeOrders = true): Promise<CustomerHomeData> {
  if (env.useMocks) {
    await delay();
    return customerHomeMock;
  }
  const [categories, products, orders] = await Promise.all([
    httpClient.get<{ data: ApiCategory[] }>('/catalog/categories'),
    httpClient.get<{ data: ApiProduct[] }>('/catalog/products', { params: { limit: 12 } }),
    includeOrders
      ? httpClient.get<{ data: ApiOrder[] }>('/orders/mine')
      : Promise.resolve({ data: { data: [] as ApiOrder[] } }),
  ]);
  const active = orders.data.data.find((o) => !FINAL_STATUSES.includes(o.status));
  return {
    categories: categories.data.data.map(toCategory),
    featured: products.data.data.map(toProduct),
    activeOrder: active
      ? { id: active.code, status: active.status, itemsText: active.itemsText }
      : null,
  };
}

export interface CategoryProducts {
  category: Category | null;
  products: Product[];
}

export async function fetchCategoryProducts(categoryId: string): Promise<CategoryProducts> {
  if (env.useMocks) {
    await delay();
    return {
      category: customerHomeMock.categories.find((c) => c.id === categoryId) ?? null,
      products: customerHomeMock.featured,
    };
  }
  const [categories, products] = await Promise.all([
    httpClient.get<{ data: ApiCategory[] }>('/catalog/categories'),
    httpClient.get<{ data: ApiProduct[] }>('/catalog/products', {
      params: { categoryId, limit: 100 },
    }),
  ]);
  const category = categories.data.data.find((c) => c.id === categoryId);
  return {
    category: category ? toCategory(category) : null,
    products: products.data.data.map(toProduct),
  };
}

export interface PlaceOrderInput {
  items: { productId: string; quantity: number }[];
  addressId?: string;
  addressText?: string;
  location?: { lat: number; lng: number };
}

export async function placeOrder(input: PlaceOrderInput): Promise<{ code: string }> {
  if (env.useMocks) {
    await delay();
    return { code: 'SD-10483' };
  }
  const res = await httpClient.post<{ data: { code: string } }>('/orders', input);
  return res.data.data;
}
