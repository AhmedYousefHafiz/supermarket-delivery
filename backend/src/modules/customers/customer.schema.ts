import { z } from 'zod';
import { objectIdSchema, paginationSchema } from '../../core/http/pagination.js';
import { emailSchema, mobileSchema } from '../../core/utils/zodFields.js';
import { CUSTOMER_STATUSES } from './customer.model.js';

const fullName = z.string().trim().min(2).max(120);

export const createCustomerSchema = z.object({
  mobile: mobileSchema,
  fullName,
  email: emailSchema.optional(),
  alternativeMobile: mobileSchema.optional(),
  status: z.enum(CUSTOMER_STATUSES).default('active'),
});

export const updateCustomerSchema = z
  .object({
    fullName,
    email: emailSchema.nullable(),
    alternativeMobile: mobileSchema.nullable(),
    mobile: mobileSchema,
    status: z.enum(CUSTOMER_STATUSES),
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const searchCustomersQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(CUSTOMER_STATUSES).optional(),
});

export const customerIdParamsSchema = z.object({ id: objectIdSchema });

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type SearchCustomersQuery = z.infer<typeof searchCustomersQuerySchema>;
