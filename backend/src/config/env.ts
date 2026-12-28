import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
    /** Access token lifetime (short: logout/deactivation only affect it after expiry). */
    JWT_EXPIRES_IN: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    LOGIN_MAX_FAILED_ATTEMPTS: z.coerce.number().int().positive().default(5),
    LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
    OTP_TTL_SECONDS: z.coerce.number().int().positive().default(300),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().nonnegative().default(60),
    OTP_MAX_SENDS_PER_HOUR: z.coerce.number().int().positive().default(5),
    /** When false, customers sign in with just their mobile number (no SMS code). Less secure. */
    CUSTOMER_OTP_REQUIRED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    /** Where uploaded product images are stored; mount a volume here in containers. */
    UPLOADS_DIR: z.string().default('uploads'),
    SMS_PROVIDER: z.enum(['mock']).default('mock'),
    /** The mock provider delivers nothing; production must opt in explicitly. */
    ALLOW_MOCK_SMS_IN_PRODUCTION: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    /** Shared secret for the WhatsApp bot service; the /bot endpoints are disabled when unset. */
    BOT_API_KEY: z.string().min(32, 'BOT_API_KEY must be at least 32 characters').optional(),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:5173')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
  })
  .refine(
    (value) =>
      !(
        value.NODE_ENV === 'production' &&
        value.SMS_PROVIDER === 'mock' &&
        !value.ALLOW_MOCK_SMS_IN_PRODUCTION
      ),
    {
      path: ['SMS_PROVIDER'],
      message:
        'The mock SMS provider cannot be used in production (set ALLOW_MOCK_SMS_IN_PRODUCTION=true only for demos)',
    },
  );

export type Env = z.infer<typeof envSchema>;

/** Validates raw variables and fails fast with a readable message. */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${details}`);
  }
  return result.data;
}

export const env: Env = parseEnv(process.env);
