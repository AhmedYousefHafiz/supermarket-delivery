import { z } from 'zod';
import { mobileSchema } from '../../core/utils/zodFields.js';

/** Email or Egyptian mobile; malformed values simply fail authentication (no format hints). */
export const employeeLoginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128),
});

/** Phase 1 contract kept for the existing frontend. */
export const legacyLoginSchema = z
  .object({
    identifier: z.string().trim().min(3).max(254).optional(),
    email: z.string().trim().min(3).max(254).optional(),
    password: z.string().min(1).max(128),
  })
  .refine((v) => v.identifier || v.email, {
    message: 'identifier is required',
    path: ['identifier'],
  });

export const sendOtpSchema = z.object({ mobile: mobileSchema });

export const verifyOtpSchema = z.object({
  mobile: mobileSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Code must be 6 digits'),
  fullName: z.string().trim().min(2).max(120).optional(),
});

export const customerLoginSchema = z.object({
  mobile: mobileSchema,
  fullName: z.string().trim().min(2).max(120).optional(),
});

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(200) });

export type EmployeeLoginInput = z.infer<typeof employeeLoginSchema>;
export type LegacyLoginInput = z.infer<typeof legacyLoginSchema>;
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type CustomerLoginInput = z.infer<typeof customerLoginSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
