import { randomUUID } from 'node:crypto';
import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import type { SignOptions } from 'jsonwebtoken';

/** What both kinds of token carry (lecture 02 A s27, s39): the user's id. */
export type TokenInfo = { _id: string };

/** The token after the scheme word of `Authorization: JWT <token>` (02 A s29); any scheme word works, as on the slide. */
export const getTokenFromRequest = (req: Request): string | undefined => {
  const authHeaders = req.headers['authorization'];
  return authHeaders && authHeaders.split(' ')[1];
};

/** Signs an access token `{ _id }` that lasts `process.env.TOKEN_EXPIRATION`, read now (02 A s27, s55). */
export function signAccessToken(userId: string): string {
  return jwt.sign({ _id: userId }, process.env.ACCESS_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.TOKEN_EXPIRATION as SignOptions['expiresIn'],
  });
}

/**
 * Signs a refresh token `{ _id }` with its own secret and `REFRESH_TOKEN_EXPIRATION`. The unique
 * id (`jti`) makes two tokens issued in the same second differ, so each device has a token of its
 * own and `indexOf` finds the right entry (row U4).
 */
export function signRefreshToken(userId: string): string {
  return jwt.sign({ _id: userId }, process.env.REFRESH_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.REFRESH_TOKEN_EXPIRATION as SignOptions['expiresIn'],
    jwtid: randomUUID(),
  });
}

function verify(token: string, secret: string): TokenInfo {
  // `algorithms` blocks `alg: none` and algorithm switching.
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || typeof payload._id !== 'string') {
    throw new jwt.JsonWebTokenError('invalid token');
  }
  return <TokenInfo>payload;
}

/** Verifies signature and expiry; throws the `jsonwebtoken` error (its message is what the client gets). */
export const verifyAccessToken = (token: string): TokenInfo =>
  verify(token, process.env.ACCESS_TOKEN_SECRET as string);

/** Same for a refresh token; an access token fails here because the secrets differ. */
export const verifyRefreshToken = (token: string): TokenInfo =>
  verify(token, process.env.REFRESH_TOKEN_SECRET as string);

/**
 * The `iat` of a token in seconds, read with `jwt.decode` (no signature check; the stored tokens
 * were verified or signed here). A token with no readable `iat` counts as the oldest, 0.
 */
export function issuedAtOf(token: string): number {
  const payload = jwt.decode(token);
  return typeof payload === 'object' && payload !== null && typeof payload.iat === 'number'
    ? payload.iat
    : 0;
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
