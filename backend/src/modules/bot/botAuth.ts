import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import { AppError, UnauthorizedError } from '../../core/errors/AppError.js';
import { sha256 } from '../../core/utils/crypto.js';

/** Service-to-service guard for the WhatsApp bot (shared secret in `x-bot-key`). */
export function botAuth(req: Request, _res: Response, next: NextFunction): void {
  const expected = env.BOT_API_KEY;
  if (!expected) {
    next(new AppError(503, 'BOT_DISABLED', 'The bot integration is not enabled'));
    return;
  }
  const provided = req.header('x-bot-key') ?? '';
  // Hash both sides so the comparison is constant-time regardless of length.
  const ok = timingSafeEqual(
    Buffer.from(sha256(provided), 'hex'),
    Buffer.from(sha256(expected), 'hex'),
  );
  next(ok ? undefined : new UnauthorizedError('Invalid bot credentials'));
}
