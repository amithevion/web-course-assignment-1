import { Request, Response } from 'express';
import httpStatus from 'http-status';
import jwt from 'jsonwebtoken';
import { UNAUTHORIZED_MESSAGE } from '../common/messages';
import { exceedsPasswordBytes } from '../common/password_rules';
import { logError } from '../common/log_error';
import { sendCaughtError, sendError, sendInvalidToken } from '../common/send_error';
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

const INVALID_REQUEST = 'invalid request';

const sendRefreshError = (res: Response, err: unknown) => {
  if (err instanceof jwt.JsonWebTokenError) return sendInvalidToken(res, err.message);
  logError(err);
  sendCaughtError(res, err);
};

const register = async (req: Request, res: Response) => {
  const { name, email, password } = req.body;
  try {
    const result = await createUser({ name, email, password, role: 'user' });
    if ('error' in result) return sendError(res, result.error, result.status);
    res.status(httpStatus.CREATED).send(result.user);
  } catch (err) {
    logError(err);
    sendCaughtError(res, err);
  }
};

const login = async (req: Request, res: Response) => {
  const { email, password } = req.body;
  if (email == null || password == null) return sendError(res, BAD_CREDENTIALS_MESSAGE);
  // bcrypt reads only 72 bytes, so a longer password could match a stored prefix.
  if (exceedsPasswordBytes(password))
    return sendError(res, BAD_CREDENTIALS_MESSAGE, httpStatus.UNAUTHORIZED);
  try {
    const user = await verifyCredentials(email, password);
    if (user == null) return sendError(res, BAD_CREDENTIALS_MESSAGE, httpStatus.UNAUTHORIZED);
    const accessToken = signAccessToken(user._id);
    const refreshToken = signRefreshToken(user._id);
    const stored = await retryOnVersionError(async () => {
      const found = await User.findById(user._id).select('+refresh_tokens');
      if (found == null) return false;
      found.refresh_tokens = pruneRefreshTokens([...found.refresh_tokens, refreshToken]);
      await found.save({ timestamps: false });
      return true;
    });
    // The account was deleted while logging in.
    if (!stored) return sendError(res, BAD_CREDENTIALS_MESSAGE, httpStatus.UNAUTHORIZED);
    res.status(httpStatus.OK).send({ accessToken, refreshToken });
  } catch (err) {
    logError(err);
    sendCaughtError(res, err);
  }
};

const logout = async (req: Request, res: Response) => {
  const refreshToken = getTokenFromRequest(req);
  if (refreshToken == null) return sendError(res, UNAUTHORIZED_MESSAGE, httpStatus.UNAUTHORIZED);
  try {
    const info = verifyRefreshToken(refreshToken);
    const removed = await retryOnVersionError(async () => {
      const user = await User.findById(info._id).select('+refresh_tokens');
      if (user == null) return false;
      // A signed token that is not stored was already used: sign out every device.
      if (!user.refresh_tokens.includes(refreshToken)) {
        user.refresh_tokens = [];
        await user.save({ timestamps: false });
        return false;
      }
      user.refresh_tokens.splice(user.refresh_tokens.indexOf(refreshToken), 1);
      await user.save({ timestamps: false });
      return true;
    });
    if (!removed) return sendInvalidToken(res, INVALID_REQUEST);
    res.status(httpStatus.OK).send();
  } catch (err) {
    sendRefreshError(res, err);
  }
};

const refresh = async (req: Request, res: Response) => {
  const refreshToken = getTokenFromRequest(req);
  if (refreshToken == null) return sendError(res, UNAUTHORIZED_MESSAGE, httpStatus.UNAUTHORIZED);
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
      user.refresh_tokens[user.refresh_tokens.indexOf(refreshToken)] = newRefreshToken;
      user.refresh_tokens = pruneRefreshTokens(user.refresh_tokens);
      await user.save({ timestamps: false });
      return { accessToken, refreshToken: newRefreshToken };
    });
    if (pair == null) return sendInvalidToken(res, INVALID_REQUEST);
    res.status(httpStatus.OK).send(pair);
  } catch (err) {
    sendRefreshError(res, err);
  }
};

export default { register, login, logout, refresh };
