import { createHash, randomUUID } from 'node:crypto';
import { Request } from 'express';
import jwt from 'jsonwebtoken';
import { SignOptions } from 'jsonwebtoken';

export type TokenInfo = { _id: string };

export const getTokenFromRequest = (req: Request): string | undefined => {
  const authHeaders = req.headers['authorization'];
  // Any other prefix, or none, counts as no token.
  return /^Bearer +(\S+)/i.exec(authHeaders ?? '')?.[1];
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

// Only the hash is stored, so a leaked database holds no usable token.
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
