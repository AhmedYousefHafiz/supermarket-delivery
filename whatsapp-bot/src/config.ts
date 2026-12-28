import 'dotenv/config';
import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4100),
    WHATSAPP_VERIFY_TOKEN: z.string().min(8),
    WHATSAPP_APP_SECRET: z.string().optional(),
    WHATSAPP_ACCESS_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
    GRAPH_API_VERSION: z.string().default('v21.0'),
    WHATSAPP_DRY_RUN: bool.default(true),
    BACKEND_URL: z.url(),
    BOT_API_KEY: z.string().min(32),
    SESSION_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  })
  .superRefine((v, ctx) => {
    if (v.WHATSAPP_DRY_RUN) return;
    for (const key of [
      'WHATSAPP_APP_SECRET',
      'WHATSAPP_ACCESS_TOKEN',
      'WHATSAPP_PHONE_NUMBER_ID',
    ] as const) {
      if (!v[key])
        ctx.addIssue({ code: 'custom', path: [key], message: 'Required unless dry-run' });
    }
  });

export type Config = z.infer<typeof schema>;

export function loadConfig(source: NodeJS.ProcessEnv = process.env): Config {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid configuration:\n${details}`);
  }
  return parsed.data;
}
