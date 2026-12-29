import { env } from '../../../core/config/env';
import { httpClient, unwrap } from '../../../core/api/httpClient';
import { delay } from '../../../shared/types';

export interface AdminCategory {
  id: string;
  slug: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CategoryInput {
  slug?: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminProduct {
  id: string;
  nameAr: string;
  nameEn?: string;
  categoryId: string;
  price: number;
  compareAtPrice?: number;
  /** ISO time the offer ends; afterwards the price reverts to `compareAtPrice`. */
  offerEndsAt?: string;
  unit?: string;
  imageUrl?: string;
  stock: number;
  isActive: boolean;
}

export interface ProductInput {
  nameAr: string;
  nameEn?: string | null;
  categoryId: string;
  price: number;
  compareAtPrice?: number | null;
  offerEndsAt?: string | null;
  unit?: string | null;
  imageUrl?: string | null;
  stock: number;
  isActive: boolean;
}

const mockCategories: AdminCategory[] = [
  { id: 'c1', slug: 'dairy', nameAr: 'ألبان', nameEn: 'Dairy', sortOrder: 0, isActive: true },
  { id: 'c2', slug: 'bakery', nameAr: 'مخبوزات', nameEn: 'Bakery', sortOrder: 1, isActive: true },
];
const mockProducts: AdminProduct[] = [
  {
    id: 'p1',
    nameAr: 'لبن',
    nameEn: 'Milk',
    categoryId: 'c1',
    price: 52,
    stock: 40,
    isActive: true,
  },
];
let mockSeq = 100;

export async function listAdminCategories(): Promise<AdminCategory[]> {
  if (env.useMocks) {
    await delay();
    return [...mockCategories];
  }
  return unwrap<AdminCategory[]>(httpClient.get('/catalog/categories'));
}

export async function saveCategory(
  input: CategoryInput,
  existing?: AdminCategory,
): Promise<AdminCategory> {
  if (env.useMocks) {
    await delay();
    if (existing) return Object.assign(existing, input);
    const created = { ...input, id: `c${mockSeq++}`, slug: input.slug ?? '' };
    mockCategories.push(created);
    return created;
  }
  if (existing) {
    const rest = { ...input };
    delete rest.slug;
    return unwrap<AdminCategory>(httpClient.patch(`/catalog/categories/${existing.id}`, rest));
  }
  return unwrap<AdminCategory>(httpClient.post('/catalog/categories', input));
}

export async function deleteCategory(id: string): Promise<void> {
  if (env.useMocks) {
    await delay();
    mockCategories.splice(
      mockCategories.findIndex((c) => c.id === id),
      1,
    );
    return;
  }
  await httpClient.delete(`/catalog/categories/${id}`);
}

export async function listAdminProducts(categoryId: string, q: string): Promise<AdminProduct[]> {
  if (env.useMocks) {
    await delay();
    return mockProducts.filter(
      (p) => (!categoryId || p.categoryId === categoryId) && p.nameAr.includes(q),
    );
  }
  return unwrap<AdminProduct[]>(
    httpClient.get('/catalog/products', {
      params: { categoryId: categoryId || undefined, q: q || undefined, limit: 100 },
    }),
  );
}

export async function saveProduct(
  input: ProductInput,
  existing?: AdminProduct,
): Promise<AdminProduct> {
  if (env.useMocks) {
    await delay();
    if (existing) {
      return Object.assign(existing, input, {
        nameEn: input.nameEn ?? undefined,
        compareAtPrice: input.compareAtPrice ?? undefined,
        offerEndsAt: input.offerEndsAt ?? undefined,
        unit: input.unit ?? undefined,
        imageUrl: input.imageUrl ?? undefined,
      });
    }
    const created: AdminProduct = {
      ...input,
      id: `p${mockSeq++}`,
      nameEn: input.nameEn ?? undefined,
      compareAtPrice: input.compareAtPrice ?? undefined,
      offerEndsAt: input.offerEndsAt ?? undefined,
      unit: input.unit ?? undefined,
      imageUrl: input.imageUrl ?? undefined,
    };
    mockProducts.push(created);
    return created;
  }
  if (existing) {
    return unwrap<AdminProduct>(httpClient.patch(`/catalog/products/${existing.id}`, input));
  }
  const body = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== null));
  return unwrap<AdminProduct>(httpClient.post('/catalog/products', body));
}

export async function deleteProduct(id: string): Promise<void> {
  if (env.useMocks) {
    await delay();
    mockProducts.splice(
      mockProducts.findIndex((p) => p.id === id),
      1,
    );
    return;
  }
  await httpClient.delete(`/catalog/products/${id}`);
}

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** Uploads a product image and returns the URL to store as `imageUrl`. */
export async function uploadProductImage(file: File): Promise<string> {
  if (env.useMocks) {
    await delay();
    return URL.createObjectURL(file);
  }
  const { url } = await unwrap<{ url: string }>(
    httpClient.post('/catalog/images', file, { headers: { 'Content-Type': file.type } }),
  );
  return url;
}
