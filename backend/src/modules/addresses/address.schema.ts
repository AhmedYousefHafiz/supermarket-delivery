import { z } from 'zod';
import { objectIdSchema } from '../../core/http/pagination.js';
import { geoPointInput } from '../branches/branch.schema.js';

const text = (max: number) => z.string().trim().min(1).max(max);

export const createAddressSchema = z.object({
  label: text(40).optional(),
  country: text(60).default('Egypt'),
  city: text(80),
  area: text(80),
  street: text(160),
  building: text(40).optional(),
  floor: text(20).optional(),
  apartment: text(20).optional(),
  landmark: text(160).optional(),
  location: geoPointInput.optional(),
  isDefault: z.boolean().optional(),
});

export const updateAddressSchema = z
  .object({
    label: text(40).nullable(),
    country: text(60),
    city: text(80),
    area: text(80),
    street: text(160),
    building: text(40).nullable(),
    floor: text(20).nullable(),
    apartment: text(20).nullable(),
    landmark: text(160).nullable(),
    location: geoPointInput.nullable(),
    isDefault: z.boolean(),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listAddressesQuerySchema = z.object({});
export const addressIdParamsSchema = z.object({ addressId: objectIdSchema });

export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
