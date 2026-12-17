import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import { config } from '../../config/env.js';
import type { Role } from '../../contracts/dto.js';
import { UnauthorizedError } from '../errors/index.js';

export const LOGIN_REQUIRED_MESSAGE = 'Log in to do this.';
export const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Log in again.';

export interface AccessTokenClaims {
  sub: string;
  role: Role;
}

/** Signs an HS256 access token with payload { sub, role } (AD-4). */
export function signAccessToken(user: { id: string; role: Role }): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: config.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  });
}

/** Verifies signature and expiry; throws UnauthorizedError for anything wrong with the token. */
export function verifyAccessToken(token: string): { sub: string } {
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
    }
    return { sub: payload.sub };
  } catch (error) {
    if (error instanceof UnauthorizedError) throw error;
    if (error instanceof jwt.TokenExpiredError)
      throw new UnauthorizedError(SESSION_EXPIRED_MESSAGE);
    throw new UnauthorizedError(LOGIN_REQUIRED_MESSAGE);
  }
}
