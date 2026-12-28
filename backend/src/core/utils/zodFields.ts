import { z } from 'zod';
import { normalizeEgyptianMobile } from './phone.js';

/** Any accepted Egyptian format in, E.164 out. */
export const mobileSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const normalized = normalizeEgyptianMobile(value);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid Egyptian mobile number' });
      return z.NEVER;
    }
    return normalized;
  });

export const emailSchema = z.email('Enter a valid email address').trim().toLowerCase();

export const passwordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a digit');
