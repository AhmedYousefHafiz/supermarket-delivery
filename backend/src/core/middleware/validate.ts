import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates request parts with Zod. Parsed values are exposed on `res.locals.validated`
 * (Express 5 makes `req.query` read-only). ZodError is mapped by the error handler.
 */
export function validate(schemas: Schemas) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.locals.validated = {
        body: schemas.body?.parse(req.body),
        query: schemas.query?.parse(req.query),
        params: schemas.params?.parse(req.params),
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}

/** Typed accessor for the output of `validate()`. */
export function validated<B = unknown, Q = unknown, P = unknown>(
  res: Response,
): { body: B; query: Q; params: P } {
  return res.locals.validated as { body: B; query: Q; params: P };
}
