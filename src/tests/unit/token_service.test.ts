import { Request } from 'express';
import jwt from 'jsonwebtoken';
import {
  getTokenFromRequest,
  isExpiredToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../services/token_service';

const id = '665f1c2e8a3b4c5d6e7f8091';

describe('getTokenFromRequest (02 A s60)', () => {
  const req = (authorization?: string) =>
    ({ headers: authorization === undefined ? {} : { authorization } }) as Request;

  test('returns the token after `Bearer` or `JWT`, in any letter case', () => {
    expect(getTokenFromRequest(req('JWT abc'))).toBe('abc');
    expect(getTokenFromRequest(req('Bearer abc'))).toBe('abc');
    expect(getTokenFromRequest(req('bearer abc'))).toBe('abc');
  });

  test('returns nothing without a header, without a token, or with another prefix or none', () => {
    expect(getTokenFromRequest(req())).toBeUndefined();
    expect(getTokenFromRequest(req('Bearer'))).toBeUndefined();
    for (const header of ['Basic abc', 'Token abc', 'abc', 'abc def', 'BearerX abc', 'XJWT abc'])
      expect(getTokenFromRequest(req(header))).toBeUndefined();
  });
});

describe('access tokens', () => {
  test('carry only _id, are signed with ACCESS_TOKEN_SECRET and last TOKEN_EXPIRATION', () => {
    const token = signAccessToken(id);
    const payload = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET as string) as jwt.JwtPayload;
    expect(payload._id).toBe(id);
    expect(Object.keys(payload).sort()).toEqual(['_id', 'exp', 'iat']);
    expect(payload.exp! - payload.iat!).toBe(15 * 60);
    expect(verifyAccessToken(token)).toMatchObject({ _id: id });
  });

  test('read TOKEN_EXPIRATION from process.env at the call that signs (02 A s55)', () => {
    const original = process.env.TOKEN_EXPIRATION;
    process.env.TOKEN_EXPIRATION = '3s';
    try {
      const payload = jwt.decode(signAccessToken(id)) as jwt.JwtPayload;
      expect(payload.exp! - payload.iat!).toBe(3);
    } finally {
      process.env.TOKEN_EXPIRATION = original;
    }
  });

  test('are refused when they are really refresh tokens', () => {
    expect(() => verifyAccessToken(signRefreshToken(id))).toThrow('invalid signature');
  });

  test('are refused when the algorithm is none or the signature is cut', () => {
    const unsigned = jwt.sign({ _id: id }, '', { algorithm: 'none' });
    expect(() => verifyAccessToken(unsigned)).toThrow(jwt.JsonWebTokenError);
    expect(() => verifyAccessToken(signAccessToken(id).slice(0, -4))).toThrow(
      jwt.JsonWebTokenError,
    );
  });

  test('are refused when the payload has no _id', () => {
    const noId = jwt.sign({ role: 'admin' }, process.env.ACCESS_TOKEN_SECRET as string);
    expect(() => verifyAccessToken(noId)).toThrow('invalid token');
  });
});

describe('refresh tokens', () => {
  test('carry _id and a jti, are signed with REFRESH_TOKEN_SECRET and last REFRESH_TOKEN_EXPIRATION', () => {
    const token = signRefreshToken(id);
    const payload = jwt.verify(token, process.env.REFRESH_TOKEN_SECRET as string) as jwt.JwtPayload;
    expect(payload._id).toBe(id);
    expect(payload.jti).toMatch(/^[0-9a-f-]{36}$/);
    expect(payload.exp! - payload.iat!).toBe(7 * 24 * 60 * 60);
    expect(payload).not.toHaveProperty('role');
    expect(payload).not.toHaveProperty('sub');
    expect(verifyRefreshToken(token)).toMatchObject({ _id: id });
  });

  test('differ even when signed in the same second', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => signRefreshToken(id)));
    expect(tokens.size).toBe(50);
  });

  test('are refused when they are really access tokens', () => {
    expect(() => verifyRefreshToken(signAccessToken(id))).toThrow('invalid signature');
  });

  test('throw the jsonwebtoken error, whose text the handlers send (jwt expired, jwt malformed)', () => {
    const expired = jwt.sign({ _id: id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -5,
    });
    expect(() => verifyRefreshToken(expired)).toThrow('jwt expired');
    expect(() => verifyRefreshToken('junk')).toThrow('jwt malformed');
    const noId = jwt.sign({}, process.env.REFRESH_TOKEN_SECRET as string);
    expect(() => verifyRefreshToken(noId)).toThrow('invalid token');
  });
});

describe('isExpiredToken', () => {
  const sign = (expiresIn: number) =>
    jwt.sign({ _id: id }, process.env.REFRESH_TOKEN_SECRET as string, { expiresIn });

  test('is true for a token that has expired and false for a live or unreadable one', () => {
    expect(isExpiredToken(sign(-5))).toBe(true);
    expect(isExpiredToken(sign(3600))).toBe(false);
    expect(isExpiredToken('not-a-jwt')).toBe(false);
  });

  test('with a grace period, counts a token as expired only after the grace has passed too', () => {
    expect(isExpiredToken(sign(-5), 60)).toBe(false);
    expect(isExpiredToken(sign(-120), 60)).toBe(true);
  });
});
