import type { Request, Response } from 'express';
import { exceedsPasswordBytes } from '../common/password_rules';
import { errorMessage, sendError } from '../common/send_error';
import User from '../models/user_model';
import { BAD_CREDENTIALS_MESSAGE } from '../schemas/auth_schemas';
import {
  getTokenFromRequest,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../services/token_service';
import {
  createUser,
  pruneRefreshTokens,
  retryOnVersionError,
  verifyCredentials,
} from '../services/user_service';

// Register, log in, refresh and log out (lecture 02 A): plain `(req, res)` functions exported
// together, the steps of the slides (s20-27, s39-43, s60) in their order. Auth is not a
// resource, so there is no `BaseController` here. The handlers log only their name, never the
// body (it holds passwords and tokens).
//
// The users' refresh tokens are saved with `user.save()`. The User schema has
// `optimisticConcurrency`, so a save fails with a VersionError when another request saved the
// same user first; `retryOnVersionError` then runs the steps again on the fresh document. Two
// requests with the same refresh token therefore cannot both rotate it: the second one finds the
// token gone and treats it as reuse.

const INVALID_REQUEST = 'invalid request';

/** Creates a `user` and returns the saved document; the role is fixed here, so no body can choose it (INV-10). */
const register = async (req: Request, res: Response) => {
  console.log('register');
  const { name, email, password } = req.body;
  try {
    const result = await createUser({ name, email, password, role: 'user' });
    if ('error' in result) return sendError(res, result.error);
    res.status(200).send(result.user);
  } catch (err) {
    console.log(err);
    sendError(res, errorMessage(err));
  }
};

/**
 * A new token pair for a matching email and password. A wrong email or password is a 400
 * 'bad email or password'; invalid input is a 400 with the validator's text.
 */
const login = async (req: Request, res: Response) => {
  console.log('login');
  const { email, password } = req.body;
  if (email == null || password == null) return sendError(res, BAD_CREDENTIALS_MESSAGE);
  // bcrypt reads only the first 72 bytes, so P plus any suffix would match P. No stored
  // password can be longer (register refuses it), so answer as for any wrong password.
  if (exceedsPasswordBytes(password)) return sendError(res, BAD_CREDENTIALS_MESSAGE);
  try {
    const user = await verifyCredentials(email, password);
    if (user == null) return sendError(res, BAD_CREDENTIALS_MESSAGE);
    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    await retryOnVersionError(async () => {
      const found = await User.findById(user._id).select('+refresh_tokens');
      if (found == null) throw new Error(BAD_CREDENTIALS_MESSAGE);
      found.refresh_tokens = pruneRefreshTokens([...found.refresh_tokens, refreshToken]);
      await found.save({ timestamps: false });
    });
    res.status(200).send({ accessToken, refreshToken });
  } catch (err) {
    console.log(err);
    sendError(res, errorMessage(err));
  }
};

/**
 * Invalidates one refresh token, sent as `Authorization: JWT <refreshToken>` (s43). A validly
 * signed token that is not stored was used before or never issued, so it counts as reuse, as in
 * refresh: every refresh token of that user is cleared. Every failure is a 403.
 */
const logout = async (req: Request, res: Response) => {
  console.log('logout');
  const refreshToken = getTokenFromRequest(req);
  if (refreshToken == null) return sendError(res, INVALID_REQUEST, 403);
  try {
    const info = verifyRefreshToken(refreshToken);
    const removed = await retryOnVersionError(async () => {
      const user = await User.findById(info._id).select('+refresh_tokens');
      if (user == null) return false;
      if (!user.refresh_tokens.includes(refreshToken)) {
        user.refresh_tokens = [];
        await user.save({ timestamps: false });
        return false;
      }
      user.refresh_tokens.splice(user.refresh_tokens.indexOf(refreshToken), 1);
      await user.save({ timestamps: false });
      return true;
    });
    if (!removed) return sendError(res, INVALID_REQUEST, 403);
    res.status(200).send();
  } catch (err) {
    sendError(res, errorMessage(err), 403);
  }
};

/**
 * Rotates a refresh token, sent as `Authorization: JWT <refreshToken>`, into a new pair (s41,
 * s60). The token must be stored; if it is not, it may have been stolen, so every refresh token
 * of that user is cleared. Every failure is a 400.
 */
const refresh = async (req: Request, res: Response) => {
  console.log('refresh');
  const refreshToken = getTokenFromRequest(req);
  if (refreshToken == null) return sendError(res, 'authentication missing');
  try {
    const info = verifyRefreshToken(refreshToken);
    const pair = await retryOnVersionError(async () => {
      const user = await User.findById(info._id).select('+refresh_tokens');
      if (user == null) return null;
      if (!user.refresh_tokens.includes(refreshToken)) {
        user.refresh_tokens = [];
        await user.save({ timestamps: false });
        return null;
      }
      const accessToken = signAccessToken(info._id);
      const newRefreshToken = signRefreshToken(info._id);
      // The new token takes the place of the old one (s41). The cap of 10 then drops by the
      // oldest `iat`, not by position, so a device that refreshed recently is kept ahead of older
      // tokens (tokens issued in the same second go by array position).
      user.refresh_tokens[user.refresh_tokens.indexOf(refreshToken)] = newRefreshToken;
      user.refresh_tokens = pruneRefreshTokens(user.refresh_tokens);
      await user.save({ timestamps: false });
      return { accessToken, refreshToken: newRefreshToken };
    });
    if (pair == null) return sendError(res, INVALID_REQUEST);
    res.status(200).send(pair);
  } catch (err) {
    sendError(res, errorMessage(err));
  }
};

export default { register, login, logout, refresh };
