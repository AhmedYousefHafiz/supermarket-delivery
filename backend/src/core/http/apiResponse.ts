import type { Response } from 'express';
import type { ErrorDetail } from '../errors/AppError.js';

export interface SuccessBody<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
}

export interface ErrorBody {
  success: false;
  error: { code: string; message: string; details?: ErrorDetail[] };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  options: { status?: number; meta?: Record<string, unknown> } = {},
): Response<SuccessBody<T>> {
  const body: SuccessBody<T> = { success: true, data };
  if (options.meta) body.meta = options.meta;
  return res.status(options.status ?? 200).json(body);
}

export function buildErrorBody(code: string, message: string, details?: ErrorDetail[]): ErrorBody {
  return { success: false, error: { code, message, ...(details ? { details } : {}) } };
}
