import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';
import type { Role } from '../contracts/dto';
import { UnauthorizedError } from '../common/errors';

export const LOGIN_REQUIRED_MESSAGE = 'Log in to do this.';
export const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Log in again.';

export interface AccessTokenClaims {
  sub: string;
  role: Role;
}

/** Signs an HS256 access token with payload { sub, role } and `TOKEN_EXPIRATION` (AD-4). */
export function signAccessToken(user: { id: string; role: Role }): string {
  return jwt.sign({ sub: user.id, role: user.role }, process.env.ACCESS_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.TOKEN_EXPIRATION as SignOptions['expiresIn'],
  });
}

/**
 * Signs an HS256 refresh token with payload { sub } and `REFRESH_TOKEN_EXPIRATION`, with its own
 * secret. The unique id (`jti`) makes two tokens issued in the same second differ, so each device
 * has a token of its own and a rotated token never equals the one it replaces.
 */
export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId }, process.env.REFRESH_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.REFRESH_TOKEN_EXPIRATION as SignOptions['expiresIn'],
    jwtid: randomUUID(),
  });
}

function verify(token: string, secret: string): { sub: string } {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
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

/** Verifies signature and expiry; throws UnauthorizedError for anything wrong with the token. */
export function verifyAccessToken(token: string): { sub: string } {
  return verify(token, process.env.ACCESS_TOKEN_SECRET as string);
}

/** Same for a refresh token; an access token fails here because the secrets differ. */
export function verifyRefreshToken(token: string): { sub: string } {
  return verify(token, process.env.REFRESH_TOKEN_SECRET as string);
}

/**
 * True when the token carries an `exp` that passed more than `graceSeconds` ago (default 0). It
 * does not check the signature, and anything it cannot read is not called expired.
 */
export function isExpiredToken(token: string, graceSeconds = 0): boolean {
  const payload = jwt.decode(token);
  return (
    typeof payload === 'object' &&
    payload !== null &&
    typeof payload.exp === 'number' &&
    (payload.exp + graceSeconds) * 1000 <= Date.now()
  );
}
