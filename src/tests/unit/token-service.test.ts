import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../../common/errors';
import {
  isExpiredToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../services/token_service';

const id = '665f1c2e8a3b4c5d6e7f8091';

describe('access tokens', () => {
  it('carry sub and role, are signed with TOKEN_SECRET and last TOKEN_EXPIRATION', () => {
    const token = signAccessToken({ id, role: 'admin' });
    const payload = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET as string) as jwt.JwtPayload;
    expect(payload).toMatchObject({ sub: id, role: 'admin' });
    expect(payload.exp! - payload.iat!).toBe(15 * 60);
    expect(verifyAccessToken(token)).toEqual({ sub: id });
  });

  it('are refused when they are really refresh tokens', () => {
    expect(() => verifyAccessToken(signRefreshToken(id))).toThrow(UnauthorizedError);
  });

  it('are refused when the algorithm is none or the signature is cut', () => {
    const unsigned = jwt.sign({ sub: id, role: 'admin' }, '', { algorithm: 'none' });
    expect(() => verifyAccessToken(unsigned)).toThrow(UnauthorizedError);
    expect(() => verifyAccessToken(signAccessToken({ id, role: 'user' }).slice(0, -4))).toThrow(
      UnauthorizedError,
    );
  });
});

describe('refresh tokens', () => {
  it('carry sub and a jti, are signed with REFRESH_TOKEN_SECRET and last REFRESH_TOKEN_EXPIRATION', () => {
    const token = signRefreshToken(id);
    const payload = jwt.verify(token, process.env.REFRESH_TOKEN_SECRET as string) as jwt.JwtPayload;
    expect(payload.sub).toBe(id);
    expect(payload.jti).toMatch(/^[0-9a-f-]{36}$/);
    expect(payload.exp! - payload.iat!).toBe(7 * 24 * 60 * 60);
    expect(payload).not.toHaveProperty('role');
    expect(verifyRefreshToken(token)).toEqual({ sub: id });
  });

  it('differ even when signed in the same second', () => {
    const tokens = new Set(Array.from({ length: 50 }, () => signRefreshToken(id)));
    expect(tokens.size).toBe(50);
  });

  it('are refused when they are really access tokens', () => {
    expect(() => verifyRefreshToken(signAccessToken({ id, role: 'user' }))).toThrow(
      UnauthorizedError,
    );
  });

  it('say the session expired for an expired token and log in for any other fault', () => {
    const expired = jwt.sign({ sub: id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -5,
    });
    expect(() => verifyRefreshToken(expired)).toThrow('Your session has expired. Log in again.');
    expect(() => verifyRefreshToken('junk')).toThrow('Log in to do this.');
    const noSub = jwt.sign({}, process.env.REFRESH_TOKEN_SECRET as string);
    expect(() => verifyRefreshToken(noSub)).toThrow('Log in to do this.');
  });
});

describe('isExpiredToken', () => {
  const sign = (expiresIn: number) =>
    jwt.sign({ sub: id }, process.env.REFRESH_TOKEN_SECRET as string, { expiresIn });

  it('is true for a token that has expired and false for a live or unreadable one', () => {
    expect(isExpiredToken(sign(-5))).toBe(true);
    expect(isExpiredToken(sign(3600))).toBe(false);
    expect(isExpiredToken('not-a-jwt')).toBe(false);
  });

  it('with a grace period, counts a token as expired only after the grace has passed too', () => {
    expect(isExpiredToken(sign(-5), 60)).toBe(false);
    expect(isExpiredToken(sign(-120), 60)).toBe(true);
  });
});
