import { z } from 'zod';
import { imageUrl } from '../catalog/catalog.schema.js';

const endsAt = z.iso.datetime({ offset: true }).transform((v) => new Date(v));

export const createOfferSchema = z
  .object({
    titleAr: z.string().trim().min(1).max(120),
    titleEn: z.string().trim().min(1).max(120),
    descriptionAr: z.string().trim().min(1).max(300).optional(),
    descriptionEn: z.string().trim().min(1).max(300).optional(),
    imageUrl: imageUrl.optional(),
    endsAt: endsAt.optional(),
    sortOrder: z.number().int().min(0).max(10_000).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const updateOfferSchema = z
  .object({
    titleAr: z.string().trim().min(1).max(120),
    titleEn: z.string().trim().min(1).max(120),
    descriptionAr: z.string().trim().min(1).max(300).nullable(),
    descriptionEn: z.string().trim().min(1).max(300).nullable(),
    imageUrl: imageUrl.nullable(),
    endsAt: endsAt.nullable(),
    sortOrder: z.number().int().min(0).max(10_000),
    isActive: z.boolean(),
  })
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field');

export type CreateOfferInput = z.infer<typeof createOfferSchema>;
export type UpdateOfferInput = z.infer<typeof updateOfferSchema>;
