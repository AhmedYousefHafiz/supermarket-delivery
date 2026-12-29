import { model, Schema } from 'mongoose';
import type { HydratedDocument, Types } from 'mongoose';

export interface ICategory {
  slug: string;
  nameAr: string;
  nameEn: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProduct {
  nameAr: string;
  nameEn?: string;
  categoryId: Types.ObjectId;
  /** Selling price in EGP. */
  price: number;
  /** Price before the offer; a value above `price` marks the product as on offer. */
  compareAtPrice?: number;
  /** When set, the offer stops at this instant and the price reverts to `compareAtPrice`. */
  offerEndsAt?: Date;
  unit?: string;
  imageUrl?: string;
  /** Units on hand; orders deduct from it and cancellations return it. */
  stock: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type CategoryDoc = HydratedDocument<ICategory>;
export type ProductDoc = HydratedDocument<IProduct>;

const categorySchema = new Schema<ICategory>(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 60,
    },
    nameAr: { type: String, required: true, trim: true, maxlength: 80 },
    nameEn: { type: String, required: true, trim: true, maxlength: 80 },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
categorySchema.index({ isActive: 1, sortOrder: 1 });

const productSchema = new Schema<IProduct>(
  {
    nameAr: { type: String, required: true, trim: true, maxlength: 160 },
    nameEn: { type: String, trim: true, maxlength: 160 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    price: { type: Number, required: true, min: 0 },
    compareAtPrice: { type: Number, min: 0 },
    offerEndsAt: { type: Date },
    unit: { type: String, trim: true, maxlength: 40 },
    imageUrl: { type: String, trim: true, maxlength: 500 },
    stock: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
productSchema.index({ categoryId: 1, isActive: 1, nameAr: 1 });

type PricedProduct = Pick<IProduct, 'price' | 'compareAtPrice' | 'offerEndsAt'>;

const hasOffer = (p: PricedProduct): boolean =>
  p.compareAtPrice !== undefined && p.compareAtPrice !== null && p.compareAtPrice > p.price;
const hasExpired = (p: PricedProduct, now: Date): boolean =>
  p.offerEndsAt !== undefined && p.offerEndsAt !== null && p.offerEndsAt <= now;

export const isOfferActive = (p: PricedProduct, now = new Date()): boolean =>
  hasOffer(p) && !hasExpired(p, now);

/** The price to charge now: an expired offer reverts to the pre-offer price. */
export const effectivePrice = (p: PricedProduct, now = new Date()): number =>
  hasOffer(p) && hasExpired(p, now) ? p.compareAtPrice! : p.price;

export const CategoryModel = model<ICategory>('Category', categorySchema);
export const ProductModel = model<IProduct>('Product', productSchema);

/** Categories published on the Makkah Market site; seeded idempotently. */
export const DEFAULT_CATEGORIES: Pick<ICategory, 'slug' | 'nameAr' | 'nameEn'>[] = [
  { slug: 'legumes-spices', nameAr: 'بقوليات وعطارة', nameEn: 'Legumes & spices' },
  { slug: 'cheese-dairy', nameAr: 'جبن وألبان', nameEn: 'Cheese & dairy' },
  { slug: 'detergents', nameAr: 'منظفات', nameEn: 'Detergents' },
  { slug: 'frozen', nameAr: 'مجمدات', nameEn: 'Frozen' },
  { slug: 'juices-drinks', nameAr: 'عصائر ومشروبات', nameEn: 'Juices & drinks' },
  { slug: 'bread', nameAr: 'الخبز', nameEn: 'Bread' },
  { slug: 'sweets-biscuits', nameAr: 'حلويات وبسكوت', nameEn: 'Sweets & biscuits' },
  { slug: 'frozen-meals', nameAr: 'أكلات مجمدة', nameEn: 'Frozen meals' },
  { slug: 'canned-food', nameAr: 'أكلات معلبة', nameEn: 'Canned food' },
  { slug: 'chips', nameAr: 'شيبسي', nameEn: 'Chips' },
];

export async function seedDefaultCategories(): Promise<number> {
  const result = await CategoryModel.bulkWrite(
    DEFAULT_CATEGORIES.map((c, index) => ({
      updateOne: {
        filter: { slug: c.slug },
        update: { $setOnInsert: { ...c, sortOrder: index, isActive: true } },
        upsert: true,
      },
    })),
  );
  return result.upsertedCount;
}
