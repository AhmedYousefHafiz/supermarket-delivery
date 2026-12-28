import { z } from 'zod';
import { booleanQuery, paginationSchema } from '../../core/http/pagination.js';

export const geoPointInput = z.object({
  type: z.literal('Point').default('Point'),
  coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
});

export const createBranchSchema = z.object({
  code: z.string().trim().min(2).max(20).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(30).optional(),
  address: z.object({
    city: z.string().trim().min(1).max(80),
    area: z.string().trim().min(1).max(80),
    street: z.string().trim().min(1).max(160),
  }),
  location: geoPointInput.optional(),
  isActive: z.boolean().default(true),
});

export const listBranchesQuerySchema = paginationSchema.extend({
  isActive: booleanQuery.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type ListBranchesQuery = z.infer<typeof listBranchesQuerySchema>;
