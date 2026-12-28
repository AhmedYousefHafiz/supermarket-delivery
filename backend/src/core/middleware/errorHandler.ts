import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { env } from '../../config/env.js';
import {
  AppError,
  BadRequestError,
  TooManyRequestsError,
  ValidationError,
} from '../errors/AppError.js';
import { buildErrorBody } from '../http/apiResponse.js';
import { logger } from '../logger.js';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`));
}

interface DuplicateKeyLike {
  code: number;
  keyPattern?: Record<string, unknown>;
}

const isDuplicateKeyError = (err: unknown): err is DuplicateKeyLike =>
  typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 11000;

/** Maps persistence errors (duplicate keys, schema validation, bad ids) to client errors. */
function translateMongoError(err: unknown): unknown {
  if (isDuplicateKeyError(err)) {
    const fields = Object.keys(err.keyPattern ?? {});
    return new AppError(
      409,
      'DUPLICATE_KEY',
      fields.length ? `${fields.join(', ')} already exists` : 'Resource already exists',
      fields.map((field) => ({ field, message: 'Must be unique' })),
    );
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return new ValidationError(
      Object.entries(err.errors).map(([field, e]) => ({ field, message: e.message })),
    );
  }
  if (err instanceof mongoose.Error.CastError) {
    return new BadRequestError(`Invalid value for ${err.path}`);
  }
  return err;
}

/** Single place where every error is translated into the API error contract. */
export function errorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof ZodError) {
    err = new ValidationError(
      err.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    );
  }

  err = translateMongoError(err);

  if (err instanceof TooManyRequestsError && err.retryAfterSeconds !== undefined) {
    res.setHeader('Retry-After', String(err.retryAfterSeconds));
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json(buildErrorBody(err.code, err.message, err.details));
    return;
  }

  // Malformed JSON bodies surface from express.json() as SyntaxError with status 400.
  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res.status(400).json(buildErrorBody('INVALID_JSON', 'Request body is not valid JSON'));
    return;
  }

  logger.error(
    'Unhandled error',
    err instanceof Error ? { message: err.message, stack: err.stack } : err,
  );
  const message =
    env.NODE_ENV === 'production' || !(err instanceof Error)
      ? 'Internal server error'
      : err.message;
  res.status(500).json(buildErrorBody('INTERNAL_ERROR', message));
}
