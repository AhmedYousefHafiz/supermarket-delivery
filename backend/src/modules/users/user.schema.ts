import { z } from 'zod';
import { EMPLOYEE_ROLES } from '../../core/auth/roles.js';
import { booleanQuery, objectIdSchema, paginationSchema } from '../../core/http/pagination.js';
import { emailSchema, mobileSchema, passwordSchema } from '../../core/utils/zodFields.js';

const fullName = z.string().trim().min(2).max(120);
const branchIds = z.array(objectIdSchema).max(50);

export const createUserSchema = z.object({
  email: emailSchema,
  mobile: mobileSchema.optional(),
  fullName,
  password: passwordSchema,
  role: z.enum(EMPLOYEE_ROLES),
  branchIds: branchIds.default([]),
});

export const updateUserSchema = z
  .object({
    email: emailSchema,
    mobile: mobileSchema.nullable(),
    fullName,
    role: z.enum(EMPLOYEE_ROLES),
    branchIds,
  })
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const updateUserStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const listUsersQuerySchema = paginationSchema.extend({
  role: z.enum(EMPLOYEE_ROLES).optional(),
  isActive: booleanQuery.optional(),
  branchId: objectIdSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
