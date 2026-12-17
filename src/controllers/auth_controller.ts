import type { Request, Response } from 'express';
import { UnauthorizedError } from '../common/errors';
import { exceedsPasswordBytes } from '../common/password_rules';
import type { Role, TokenPair } from '../contracts/dto';
import { BAD_CREDENTIALS_MESSAGE } from '../schemas/auth_schemas';
import type { LoginBody, RefreshBody, RegisterBody } from '../schemas/auth_schemas';
import {
  SESSION_EXPIRED_MESSAGE,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../services/token_service';
import {
  clearRefreshTokens,
  consumeRefreshToken,
  createUser,
  rotateRefreshToken,
  storeRefreshToken,
  verifyCredentials,
} from '../services/user_service';

// Register, log in, refresh and log out (lecture 02 A): plain `(req, res)` functions exported
// together. Auth is not a resource, so there is no `BaseController` here; the users collection is
// reached through the user service. The handlers log only their name, never the body (it holds
// passwords and tokens).

/** A refresh token that is not stored may have been stolen: forget all of the user's, answer 401. */
const rejectReuse = async (userId: string): Promise<never> => {
  await clearRefreshTokens(userId);
  throw new UnauthorizedError(SESSION_EXPIRED_MESSAGE);
};

/** Signs a pair and stores the refresh token on the user, one entry per device. */
const issueTokens = async (user: { id: string; role: Role }): Promise<TokenPair> => {
  const refreshToken = signRefreshToken(user.id);
  await storeRefreshToken(user.id, refreshToken);
  return {
    accessToken: signAccessToken(user),
    refreshToken,
    // Echoed so clients know how long the access token lasts.
    expiresIn: process.env.TOKEN_EXPIRATION as string,
  };
};

/** Creates a `user` and returns it, with no tokens. The role is fixed here, so no body can choose it (INV-10). */
const register = async (req: Request, res: Response) => {
  console.log('register');
  const { name, email, password } = req.body as RegisterBody;
  res.status(201).json(await createUser({ name, email, password, role: 'user' }));
};

/** The user and a new token pair for a matching email and password; 401 for any other case. */
const login = async (req: Request, res: Response) => {
  console.log('login');
  const { email, password } = req.body as LoginBody;
  // bcrypt reads only the first 72 bytes, so P plus any suffix would match P. No stored
  // password can be longer (register refuses it), so answer as for any wrong password.
  if (exceedsPasswordBytes(password)) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
  const user = await verifyCredentials(email, password);
  if (!user) throw new UnauthorizedError(BAD_CREDENTIALS_MESSAGE);
  res.status(200).json({ user, ...(await issueTokens(user)) });
};

/**
 * Invalidates one refresh token. A validly signed token that is not stored was used before or
 * never issued, so it counts as reuse, exactly as in refresh: every refresh token of that
 * user is cleared and the answer is 401.
 */
const logout = async (req: Request, res: Response) => {
  console.log('logout');
  const { refreshToken } = req.body as RefreshBody;
  const { sub } = verifyRefreshToken(refreshToken);
  if (!(await consumeRefreshToken(sub, refreshToken))) await rejectReuse(sub);
  res.status(204).end();
};

/**
 * Rotates a refresh token into a new pair. The next refresh token is signed first, then one
 * atomic write replaces the posted one with it (removed, new one appended). If that write finds
 * the posted token gone, it was never stored or was used before, which means it may have been
 * stolen, so every refresh token of that user is cleared.
 */
const refresh = async (req: Request, res: Response) => {
  console.log('refresh');
  const { refreshToken } = req.body as RefreshBody;
  const { sub } = verifyRefreshToken(refreshToken);
  const next = signRefreshToken(sub);
  const user = await rotateRefreshToken(sub, refreshToken, next);
  if (!user) return rejectReuse(sub);
  // The role comes from the same write, so a promotion or demotion shows in the new access token.
  res.status(200).json({
    accessToken: signAccessToken({ id: sub, role: user.role }),
    refreshToken: next,
    // Echoed so clients know how long the access token lasts.
    expiresIn: process.env.TOKEN_EXPIRATION as string,
  });
};

export default { register, login, logout, refresh };
