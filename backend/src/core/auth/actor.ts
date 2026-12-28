import { ForbiddenError } from '../errors/AppError.js';
import type { AuthTokenPayload } from './jwt.js';

/** The authenticated caller, as decoded from the access token. */
export type Actor = AuthTokenPayload;

export const isAdmin = (actor: Actor): boolean =>
  actor.kind === 'employee' && actor.role === 'admin';

export function assertEmployee(actor: Actor): void {
  if (actor.kind !== 'employee') throw new ForbiddenError();
}
