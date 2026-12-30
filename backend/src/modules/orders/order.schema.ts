import { z } from 'zod';
import { paginationSchema } from '../../core/http/pagination.js';
import { ORDER_STATUSES } from './order.model.js';

export const listOrdersQuerySchema = paginationSchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export const updateOrderStatusSchema = z.object({ status: z.enum(ORDER_STATUSES) }).strict();

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

const orderLinesShape = {
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid product id'),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(50),
};

const orderAddressShape = {
  addressId: objectId.optional(),
  addressText: z.string().trim().min(5).max(400).optional(),
  /** The customer's shared (current) location; overrides the saved address's pin. */
  location: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .optional(),
};

const hasAddress = (v: { addressId?: string; addressText?: string; location?: unknown }) =>
  Boolean(v.addressId || v.addressText || v.location);
const addressRequired = {
  message: 'Provide addressId, addressText or location',
  path: ['addressId'],
};

export const placeOrderSchema = z
  .object({ ...orderLinesShape, ...orderAddressShape })
  .strict()
  .refine(hasAddress, addressRequired);

/** Staff place an order on behalf of any customer. */
export const staffPlaceOrderSchema = z
  .object({ customerId: objectId, ...orderLinesShape, ...orderAddressShape })
  .strict()
  .refine(hasAddress, addressRequired);

/** Staff edit an open order: replace its lines and/or its delivery address. */
export const editOrderSchema = z
  .object({ items: orderLinesShape.items.optional(), ...orderAddressShape })
  .strict()
  .refine((v) => v.items !== undefined || hasAddress(v), {
    message: 'Provide items or an address to change',
    path: ['items'],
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
export type StaffPlaceOrderInput = z.infer<typeof staffPlaceOrderSchema>;
export type EditOrderInput = z.infer<typeof editOrderSchema>;
export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type UpdateOrderStatusInput = z.infer<typeof updateOrderStatusSchema>;
