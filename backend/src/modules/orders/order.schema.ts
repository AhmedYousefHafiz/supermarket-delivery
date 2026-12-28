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
    /** The customer's shared (current) location; overrides the saved address's pin. */
    location: z
      .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
      .optional(),
  })
  .strict()
  .refine((v) => v.addressId || v.addressText || v.location, {
    message: 'Provide addressId, addressText or location',
    path: ['addressId'],
  });

export const assignOrderSchema = z
  .object({
    deliveryUserId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .nullable(),
  })
  .strict();

export type AssignOrderInput = z.infer<typeof assignOrderSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
