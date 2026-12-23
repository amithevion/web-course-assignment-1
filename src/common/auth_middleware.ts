import { NextFunction, Request, RequestHandler, Response } from 'express';
import { Role } from '../contracts/dto';
import { findAuthUser } from '../services/user_service';
import { getTokenFromRequest, verifyAccessToken } from '../services/token_service';
import { TokenInfo } from '../services/token_service';
import { logError } from './log_error';
import { errorMessage, sendError } from './send_error';

/** The authenticated caller: id plus the role currently stored in the database. */
export type AuthUser = Express.AuthUser;

/**
 * `authenticate` (lecture 02 A s29): the token comes from `Authorization: JWT <token>`; no token
 * is a 401 (`sendStatus`, plain "Unauthorized"), a bad or expired token is a 403 with the jwt
 * error text. After the verify it loads the user and sets `req.user = { _id, role }` from the
 * database record (the slide's payload has only `_id`, and the permission system needs the role,
 * which must follow a promotion at once). A token whose user no longer exists is a 403.
 */
const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const token = getTokenFromRequest(req);
  if (token == null) return res.sendStatus(401);
  let info: TokenInfo;
  try {
    info = verifyAccessToken(token);
  } catch (err) {
    return res.status(403).send((err as Error).message);
  }
  try {
    const user = await findAuthUser(info._id);
    if (!user) return res.status(403).send('user not found');
    req.user = user;
    next();
  } catch (err) {
    logError(err);
    sendError(res, errorMessage(err));
  }
};

export default authenticate;

/** Role guard. Use after `authenticate`: 403 when the caller's role is not listed. */
export function authorize(...roles: Role[]): RequestHandler {
  const message =
    roles.length === 1 && roles[0] === 'admin'
      ? 'Only an admin can do this.'
      : 'You are not allowed to do this.';
  return (req, res, next) => {
    if (!req.user) return void res.sendStatus(401);
    if (!roles.includes(req.user.role)) return void sendError(res, message, 403);
    next();
  };
}

/** True when the actor owns the resource or is an admin; the handler answers 403 otherwise. */
export function isOwnerOrAdmin(actor: AuthUser, ownerId: string): boolean {
  return actor.role === 'admin' || actor._id === ownerId;
}
