import type { RequestHandler } from 'express';
import { findAuthUser } from '../auth/user-lookup.js';
import { LOGIN_REQUIRED_MESSAGE, verifyAccessToken } from '../auth/token.js';
import { UnauthorizedError } from '../errors/index.js';

const BEARER = /^Bearer\s+(\S+)$/i;

/**
 * Verifies the bearer token, loads the user and sets `req.user = { id, role }` from the
 * database record (AD-4). Any problem is a 401.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const match = BEARER.exec(req.headers.authorization ?? '');
  if (!match?.[1]) throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
  const { sub } = verifyAccessToken(match[1]);
  const user = await findAuthUser(sub);
  if (!user) throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
  req.user = user;
  next();
};
