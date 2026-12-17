import jwt from 'jsonwebtoken';
import { config } from '../../config/env';
import {
  api,
  createUser,
  loginAs,
  logout,
  refresh,
  setupTestDb,
  storedRefreshTokens,
} from '../helpers';

// E01-REQ-37: logout invalidates the given refresh token (lecture 02 A).

setupTestDb();

async function member() {
  const { user, password } = await createUser({ email: 'dana@example.com' });
  return { user, password, session: await loginAs(user.email, password) };
}

describe('POST /api/v1/auth/logout', () => {
  it('answers 204 with no body, and the same refresh token then gets 401', async () => {
    const { user, session } = await member();
    const res = await logout(session.refreshToken);
    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    const after = await refresh(session.refreshToken);
    expect(after.status).toBe(401);
    expect(after.body.error.code).toBe('UNAUTHORIZED');
  });

  it('logs out one device and leaves the user’s other devices signed in', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await logout(session.refreshToken).expect(204);
    expect(await storedRefreshTokens(user.id)).toEqual([other.refreshToken]);
    await refresh(other.refreshToken).expect(200);
  });

  it('a validly signed token that is not stored counts as reuse: 401 and every refresh token of that user is cleared', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await logout(session.refreshToken).expect(204);
    const again = await logout(session.refreshToken);
    expect(again.status).toBe(401);
    expect(again.body).toEqual({
      error: { code: 'UNAUTHORIZED', message: 'Your session has expired. Log in again.' },
    });
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect((await refresh(other.refreshToken)).status).toBe(401);
  });

  it('a signed token that was never stored is reuse too', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ sub: user.id }, config.REFRESH_TOKEN_SECRET, { jwtid: 'never' });
    expect((await logout(unstored)).status).toBe(401);
    expect(await storedRefreshTokens(user.id)).toEqual([]);
    expect((await refresh(session.refreshToken)).status).toBe(401);
  });

  it('needs no access token, only the refresh token in the body', async () => {
    const { session } = await member();
    const res = await api()
      .post('/api/v1/auth/logout')
      .send({ refreshToken: session.refreshToken });
    expect(res.status).toBe(204);
  });

  it('garbage, an access token and a token signed with another secret: 401, nothing is cleared', async () => {
    const { user, session } = await member();
    const foreign = jwt.sign({ sub: user.id }, 'y'.repeat(64));
    for (const token of ['not-a-token', session.accessToken, foreign]) {
      const res = await logout(token);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
    expect(await storedRefreshTokens(user.id)).toEqual([session.refreshToken]);
  });

  it('a refresh token that expired: 401', async () => {
    const { user } = await member();
    const expired = jwt.sign({ sub: user.id }, config.REFRESH_TOKEN_SECRET, {
      expiresIn: -10,
      jwtid: 'old',
    });
    const res = await logout(expired);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Your session has expired. Log in again.');
  });

  it.each([
    ['no body', {}],
    ['a number', { refreshToken: 7 }],
  ])('%s: 400 VALIDATION_ERROR naming refreshToken', async (_name, body) => {
    const res = await api().post('/api/v1/auth/logout').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details[0].path).toBe('refreshToken');
  });

  it('the access token of a logged out device keeps working until it expires', async () => {
    const { session } = await member();
    await logout(session.refreshToken).expect(204);
    const res = await api()
      .get('/api/v1/users/me')
      .set({ Authorization: `Bearer ${session.accessToken}` });
    expect(res.status).toBe(200);
  });
});
