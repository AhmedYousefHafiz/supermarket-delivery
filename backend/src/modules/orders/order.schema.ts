import { z } from 'zod';
import { paginationSchema } from '../../core/http/pagination.js';
import { ORDER_STATUSES } from './order.model.js';

export const listOrdersQuerySchema = paginationSchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export const updateOrderStatusSchema = z.object({ status: z.enum(ORDER_STATUSES) }).strict();

export const placeOrderSchema = z
  .object({
    items: z
      .array(
        z.object({
          productId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id'),
          quantity: z.number().int().min(1).max(99),
        }),
      )
      .min(1)
      .max(50),
    addressId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
    addressText: z.string().trim().min(5).max(400).optional(),
  })
  .strict()
  .refine((v) => v.addressId || v.addressText, {
    message: 'Provide addressId or addressText',
    path: ['addressId'],
  });

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
