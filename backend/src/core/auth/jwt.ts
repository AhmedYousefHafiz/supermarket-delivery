import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { UnauthorizedError } from '../errors/AppError.js';
import { USER_ROLES } from './roles.js';
import type { PrincipalKind, UserRole } from './roles.js';

export { USER_ROLES };
export type { UserRole };

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  kind: PrincipalKind;
  /** Branches the employee may access (admins are unrestricted regardless of this list). */
  branchIds: string[];
}

const payloadSchema = z.object({
  sub: z.string(),
  role: z.enum(USER_ROLES),
  kind: z.enum(['employee', 'customer']),
  branchIds: z.array(z.string()).default([]),
});

export function signAccessToken(
  payload: Omit<AuthTokenPayload, 'kind' | 'branchIds'> &
    Partial<Pick<AuthTokenPayload, 'kind' | 'branchIds'>>,
): string {
  const claims: AuthTokenPayload = {
    kind: payload.role === 'customer' ? 'customer' : 'employee',
    branchIds: [],
    ...payload,
  };
  return jwt.sign(claims, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    return payloadSchema.parse(decoded);
  } catch {
    throw new UnauthorizedError('Invalid or expired token');
  }
}
