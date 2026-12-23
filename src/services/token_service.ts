import { randomUUID } from 'node:crypto';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { SignOptions } from 'jsonwebtoken';

export type TokenInfo = { _id: string };

export const getTokenFromRequest = (req: Request): string | undefined => {
  const authHeaders = req.headers['authorization'];
  // `JWT` is the slides' word for it; any other prefix, or none, counts as no token.
  return /^(?:Bearer|JWT) +(\S+)/i.exec(authHeaders ?? '')?.[1];
};

export function signAccessToken(userId: string): string {
  return jwt.sign({ _id: userId }, process.env.ACCESS_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.TOKEN_EXPIRATION as SignOptions['expiresIn'],
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ _id: userId }, process.env.REFRESH_TOKEN_SECRET as string, {
    algorithm: 'HS256',
    expiresIn: process.env.REFRESH_TOKEN_EXPIRATION as SignOptions['expiresIn'],
    // Makes two tokens issued in the same second differ.
    jwtid: randomUUID(),
  });
}

function verify(token: string, secret: string): TokenInfo {
  // Blocks `alg: none` and algorithm switching.
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || typeof payload._id !== 'string') {
    throw new jwt.JsonWebTokenError('invalid token');
  }
  return <TokenInfo>payload;
}

export const verifyAccessToken = (token: string): TokenInfo =>
  verify(token, process.env.ACCESS_TOKEN_SECRET as string);

export const verifyRefreshToken = (token: string): TokenInfo =>
  verify(token, process.env.REFRESH_TOKEN_SECRET as string);

export function issuedAtOf(token: string): number {
  const payload = jwt.decode(token);
  return typeof payload === 'object' && payload !== null && typeof payload.iat === 'number'
    ? payload.iat
    : 0;
}

export function isExpiredToken(token: string, graceSeconds = 0): boolean {
  const payload = jwt.decode(token);
  return (
    typeof payload === 'object' &&
    payload !== null &&
    typeof payload.exp === 'number' &&
    (payload.exp + graceSeconds) * 1000 <= Date.now()
  );
}
