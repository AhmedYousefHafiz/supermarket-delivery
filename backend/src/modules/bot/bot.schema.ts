import { z } from 'zod';
import { objectIdSchema } from '../../core/http/pagination.js';
import { mobileSchema } from '../../core/utils/zodFields.js';

export const botLookupSchema = z.object({ mobile: mobileSchema });

export const botCreateOrderSchema = z
  .object({
    mobile: mobileSchema,
    profileName: z.string().trim().max(120).optional(),
    itemsText: z.string().trim().min(1).max(2000),
    addressId: objectIdSchema.optional(),
    addressText: z.string().trim().min(5).max(400).optional(),
    messageId: z.string().trim().min(1).max(200),
  })
  .refine((v) => v.addressId || v.addressText, {
    message: 'Provide addressId or addressText',
    path: ['addressText'],
  });

export type BotLookupInput = z.infer<typeof botLookupSchema>;
export type BotCreateOrderInput = z.infer<typeof botCreateOrderSchema>;
