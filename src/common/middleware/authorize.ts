import type { RequestHandler } from 'express';
import type { Role } from '../../contracts/dto.js';
import { ForbiddenError, UnauthorizedError } from '../errors/index.js';
import { LOGIN_REQUIRED_MESSAGE } from '../auth/token.js';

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
