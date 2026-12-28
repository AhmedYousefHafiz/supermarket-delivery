import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js';
import { verifyAccessToken } from '../auth/jwt.js';
import type { AuthTokenPayload } from '../auth/jwt.js';
import type { UserRole } from '../auth/roles.js';

declare module 'express-serve-static-core' {
  interface Locals {
    auth?: AuthTokenPayload;
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    next(new UnauthorizedError());
    return;
  }
  try {
    res.locals.auth = verifyAccessToken(header.slice('Bearer '.length));
    next();
  } catch (error) {
    next(error);
  }
}

/** Allows only the listed roles. Use `authorize('customer', ...)` for customer-facing routes. */
export function authorize(...roles: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const auth = res.locals.auth;
    if (!auth) {
      next(new UnauthorizedError());
    } else if (!roles.includes(auth.role)) {
      next(new ForbiddenError());
    } else {
      next();
    }
  };
}

/** Admins can use every branch; everyone else only the branches in their token. */
export function hasBranchAccess(auth: AuthTokenPayload, branchId: string): boolean {
  if (auth.kind !== 'employee') return false;
  return auth.role === 'admin' || auth.branchIds.includes(branchId);
}

/**
 * Restricts a route to employees assigned to the branch returned by `resolve`
 * (typically a route param or body field). Customers never pass.
 */
export function branchAccess(resolve: (req: Request, res: Response) => string | undefined) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const auth = res.locals.auth;
    if (!auth) {
      next(new UnauthorizedError());
      return;
    }
    const branchId = resolve(req, res);
    if (!branchId || !hasBranchAccess(auth, branchId)) {
      next(new ForbiddenError('You do not have access to this branch'));
      return;
    }
    next();
  };
}
