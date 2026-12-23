import { NextFunction, Request, RequestHandler, Response } from 'express';
import httpStatus from 'http-status';
import { Role } from '../contracts/dto';
import { findAuthUser } from '../services/user_service';
import { getTokenFromRequest, verifyAccessToken } from '../services/token_service';
import { TokenInfo } from '../services/token_service';
import { logError } from './log_error';
import { UNAUTHORIZED_MESSAGE } from './messages';
import { sendCaughtError, sendError, sendInvalidToken } from './send_error';

export type AuthUser = Express.AuthUser;

const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const token = getTokenFromRequest(req);
  if (token == null) return sendError(res, UNAUTHORIZED_MESSAGE, httpStatus.UNAUTHORIZED);
  let info: TokenInfo;
  try {
    info = verifyAccessToken(token);
  } catch (err) {
    return sendInvalidToken(res, (err as Error).message);
  }
  try {
    const user = await findAuthUser(info._id);
    if (!user) return sendInvalidToken(res, 'user not found');
    req.user = user;
    next();
  } catch (err) {
    logError(err);
    sendCaughtError(res, err);
  }
};

export default authenticate;

export function authorize(...roles: Role[]): RequestHandler {
  const message =
    roles.length === 1 && roles[0] === 'admin'
      ? 'Only an admin can do this.'
      : 'You are not allowed to do this.';
  return (req, res, next) => {
    if (!req.user) return void sendError(res, UNAUTHORIZED_MESSAGE, httpStatus.UNAUTHORIZED);
    if (!roles.includes(req.user.role)) return void sendError(res, message, httpStatus.FORBIDDEN);
    next();
  };
}

export function isOwnerOrAdmin(actor: AuthUser, ownerId: string): boolean {
  return actor.role === 'admin' || actor._id === ownerId;
}
