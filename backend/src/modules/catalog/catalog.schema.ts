import { z } from 'zod';
import { booleanQuery, objectIdSchema, paginationSchema } from '../../core/http/pagination.js';

const price = z.number().min(0).max(1_000_000);
const offerEndsAt = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
/** An external http(s) URL or an image uploaded through /catalog/images. */
export const imageUrl = z.union([
  z.url({ protocol: /^https?$/ }).max(500),
  z.string().regex(/^\/api\/v1\/catalog\/images\/[0-9a-f-]{36}\.(png|jpg|webp)$/),
]);

export const createCategorySchema = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .max(60),
    nameAr: z.string().trim().min(1).max(80),
    nameEn: z.string().trim().min(1).max(80),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateCategorySchema = createCategorySchema
  .omit({ slug: true })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');

export const createProductSchema = z
  .object({
    nameAr: z.string().trim().min(1).max(160),
    nameEn: z.string().trim().min(1).max(160).optional(),
    categoryId: objectIdSchema,
    price,
    compareAtPrice: price.optional(),
    offerEndsAt: offerEndsAt.optional(),
    unit: z.string().trim().min(1).max(40).optional(),
    imageUrl: imageUrl.optional(),
    stock: z.number().int().min(0).max(1_000_000).default(0),
    isActive: z.boolean().default(true),
  })
  .strict()
  .refine((v) => v.compareAtPrice === undefined || v.compareAtPrice >= v.price, {
    message: 'compareAtPrice must not be lower than price',
    path: ['compareAtPrice'],
  })
  .refine((v) => v.offerEndsAt === undefined || v.compareAtPrice !== undefined, {
    message: 'offerEndsAt requires compareAtPrice',
    path: ['offerEndsAt'],
  });

export const updateProductSchema = z
  .object({
    nameAr: z.string().trim().min(1).max(160),
    nameEn: z.string().trim().min(1).max(160).nullable(),
    categoryId: objectIdSchema,
    price,
    compareAtPrice: price.nullable(),
    offerEndsAt: offerEndsAt.nullable(),
    unit: z.string().trim().min(1).max(40).nullable(),
    imageUrl: imageUrl.nullable(),
    stock: z.number().int().min(0).max(1_000_000),
    isActive: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');

export const listProductsQuerySchema = paginationSchema.extend({
  categoryId: objectIdSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  offers: booleanQuery.optional(),
  isActive: booleanQuery.optional(),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;
