import jwt from 'jsonwebtoken';
import {
  api,
  createUser,
  loginAs,
  logout,
  refresh,
  setupTestDb,
  storedRefreshTokens,
} from '../helpers';

// E01-REQ-37: logout invalidates the given refresh token, sent as `Authorization: JWT <token>`
// (lecture 02 A s43): 200 with an empty body, every failure is a 403.

setupTestDb();

async function member() {
  const { user, password } = await createUser({ email: 'dana@example.com' });
  return { user, password, session: await loginAs(user.email, password) };
}

describe('POST /auth/logout', () => {
  it('answers 200 with no body, and the same refresh token then gets 400 on refresh', async () => {
    const { user, session } = await member();
    const res = await logout(session.refreshToken);
    expect(res.status).toBe(200);
    expect(res.text).toBe('');
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    const after = await refresh(session.refreshToken);
    expect(after.status).toBe(400);
    expect(after.body).toEqual({ status: 'fail', message: 'invalid request' });
  });

  it('logs out one device and leaves the user’s other devices signed in', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await logout(session.refreshToken).expect(200);
    expect(await storedRefreshTokens(user._id)).toEqual([other.refreshToken]);
    await refresh(other.refreshToken).expect(200);
  });

  it('a validly signed token that is not stored counts as reuse: 403 and every refresh token of that user is cleared', async () => {
    const { user, session, password } = await member();
    const other = await loginAs(user.email, password);
    await logout(session.refreshToken).expect(200);
    const again = await logout(session.refreshToken);
    expect(again.status).toBe(403);
    expect(again.body).toEqual({ status: 'fail', message: 'invalid request' });
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    expect((await refresh(other.refreshToken)).status).toBe(400);
  });

  it('a signed token that was never stored is reuse too', async () => {
    const { user, session } = await member();
    const unstored = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      jwtid: 'never',
    });
    expect((await logout(unstored)).status).toBe(403);
    expect(await storedRefreshTokens(user._id)).toEqual([]);
    expect((await refresh(session.refreshToken)).status).toBe(400);
  });

  it('needs no access token, only the refresh token in the Authorization header', async () => {
    const { session } = await member();
    const res = await api()
      .post('/auth/logout')
      .set('Authorization', `JWT ${session.refreshToken}`);
    expect(res.status).toBe(200);
  });

  it('garbage, an access token and a token signed with another secret: 403, nothing is cleared', async () => {
    const { user, session } = await member();
    const foreign = jwt.sign({ _id: user._id }, 'y'.repeat(64));
    const messages = ['jwt malformed', 'invalid signature', 'invalid signature'];
    for (const [i, token] of ['not-a-token', session.accessToken, foreign].entries()) {
      const res = await logout(token);
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ status: 'fail', message: messages[i] });
    }
    expect(await storedRefreshTokens(user._id)).toEqual([session.refreshToken]);
  });

  it('a refresh token that expired: 403 jwt expired', async () => {
    const { user } = await member();
    const expired = jwt.sign({ _id: user._id }, process.env.REFRESH_TOKEN_SECRET as string, {
      expiresIn: -10,
      jwtid: 'old',
    });
    const res = await logout(expired);
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ status: 'fail', message: 'jwt expired' });
  });

  it('no header, or a header with no token after the scheme word: 403 invalid request', async () => {
    for (const request of [logout(), api().post('/auth/logout').set('Authorization', 'JWT')]) {
      const res = await request;
      expect(res.status).toBe(403);
      expect(res.body).toEqual({ status: 'fail', message: 'invalid request' });
    }
  });

  it('the token is read from the header only (row U9): a refreshToken in the body is ignored', async () => {
    const { user, session } = await member();
    const res = await api().post('/auth/logout').send({ refreshToken: session.refreshToken });
    expect(res.status).toBe(403);
    expect(await storedRefreshTokens(user._id)).toEqual([session.refreshToken]);
  });

  it('the access token of a logged out device keeps working until it expires', async () => {
    const { session } = await member();
    await logout(session.refreshToken).expect(200);
    const res = await api()
      .get('/users/me')
      .set({ Authorization: `JWT ${session.accessToken}` });
    expect(res.status).toBe(200);
  });
});
