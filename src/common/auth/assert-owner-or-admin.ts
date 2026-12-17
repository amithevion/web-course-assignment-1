import { ForbiddenError } from '../errors/index.js';
import type { AuthUser } from './auth-user.js';

/** Throws ForbiddenError(message) unless the actor owns the resource or is an admin. */
export function assertOwnerOrAdmin(actor: AuthUser, ownerId: string, message: string): void {
  if (actor.role === 'admin' || actor.id === ownerId) return;
  throw new ForbiddenError(message);
}
