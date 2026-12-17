import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from './errors';
import type { Role } from '../contracts/dto';
import { findAuthUser } from '../services/user_service';
import { LOGIN_REQUIRED_MESSAGE, verifyAccessToken } from '../services/token_service';

/** The authenticated caller: id plus the role currently stored in the database. */
export type AuthUser = Express.AuthUser;

/** `Authorization: JWT <token>` (as the lecture tests send it) or `Bearer <token>`; no other scheme. */
const TOKEN_HEADER = /^(?:JWT|Bearer)\s+(\S+)$/i;

/**
 * Verifies the access token (scheme `JWT` or `Bearer`), loads the user and sets `req.user = { id, role }` from the
 * database record (AD-4). Any problem is a 401.
 */
const authenticate: RequestHandler = async (req, _res, next) => {
  const match = TOKEN_HEADER.exec(req.headers.authorization ?? '');
  if (!match?.[1]) throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
  const { sub } = verifyAccessToken(match[1]);
  const user = await findAuthUser(sub);
  if (!user) throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
  req.user = user;
  next();
};

export default authenticate;

/** Role guard. Use after `authenticate`: 403 when the caller's role is not listed. */
export function authorize(...roles: Role[]): RequestHandler {
  const message =
    roles.length === 1 && roles[0] === 'admin'
      ? 'Only an admin can do this.'
      : 'You are not allowed to do this.';
  return (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
    if (!roles.includes(req.user.role)) throw new ForbiddenError(message);
    next();
  };
}

/** Throws ForbiddenError(message) unless the actor owns the resource or is an admin. */
export function assertOwnerOrAdmin(actor: AuthUser, ownerId: string, message: string): void {
  if (actor.role === 'admin' || actor.id === ownerId) return;
  throw new ForbiddenError(message);
}
